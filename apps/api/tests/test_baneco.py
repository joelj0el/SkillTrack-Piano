"""Adaptador de pago QR del banco, contra un servidor FALSO: nunca se llama al banco real."""

import logging
from datetime import date
from decimal import Decimal

import httpx
import pytest
from pydantic import SecretStr

from app.core.config_pagos import ConfiguracionInvalida, ConfiguracionPagos, validar
from app.modules.plans.baneco import PasarelaBaneco
from app.modules.plans.cifrado_baneco import cifrar, descifrar
from app.modules.plans.pagos import BancoNoDisponible
from tests.banco_falso import PNG, BancoFalso

# Datos SINTÉTICOS (la llave del vector es la del ejemplo público del manual del banco).
LLAVE = "0123456789ABCDEF0123456789ABCDEF"
SECRETOS = {
    "baneco_api_url": "https://banco-falso.test/ApiGateway/",
    "baneco_usuario": "usuario-prueba",
    "baneco_contrasena": "contrasena-prueba",
    "baneco_cuenta": "1234567890",
    "baneco_llave_aes": LLAVE,
}


class Reloj:
    def __init__(self) -> None:
        self.ahora = 1_000_000.0

    def __call__(self) -> float:
        return self.ahora


def configuracion(**cambios) -> ConfiguracionPagos:
    valores = {**SECRETOS, **cambios}
    return ConfiguracionPagos(
        pagos_proveedor="baneco", **{k: SecretStr(v) for k, v in valores.items()}
    )


def armar(reloj: Reloj | None = None) -> tuple[PasarelaBaneco, BancoFalso, Reloj]:
    reloj = reloj or Reloj()
    banco = BancoFalso(
        usuario=SECRETOS["baneco_usuario"],
        contrasena=SECRETOS["baneco_contrasena"],
        cuenta=SECRETOS["baneco_cuenta"],
        llave=LLAVE,
        reloj=reloj,
    )
    cliente = httpx.Client(transport=httpx.MockTransport(banco.atender))
    return PasarelaBaneco(configuracion(), cliente=cliente, reloj=reloj), banco, reloj


def generar(pasarela: PasarelaBaneco, monto: str = "50.00"):
    return pasarela.generar_qr(
        id_transaccion="ST-PRUEBA1",
        monto_bs=Decimal(monto),
        descripcion="SkillTrack-Piano – Plan Docente",
        vence=date(2026, 11, 11),
    )


# --- Cifrado y configuración ---------------------------------------------------------------------


def test_pu_baneco_01_descifra_el_vector_publico_y_cifra_ida_y_vuelta():
    vector = "KJAzqjmwjxIOqVo5J3IH0/7fGmNdzuyszrlqexVSeos="
    assert descifrar(vector, "40A318B299F245C2B697176723088629") == "1234"
    cifrado = cifrar("cuenta 123 ñ", LLAVE)
    assert descifrar(cifrado, LLAVE) == "cuenta 123 ñ"
    # IV aleatorio: el mismo texto no se cifra igual dos veces.
    assert cifrar("1234", LLAVE) != cifrar("1234", LLAVE)
    with pytest.raises(ValueError):
        cifrar("1234", "corta")


def test_pu_baneco_02_con_baneco_falta_una_variable_o_la_llave_no_mide_32_y_no_arranca():
    validar(ConfiguracionPagos(pagos_proveedor="simulado"))
    with pytest.raises(ConfiguracionInvalida) as error:
        validar(configuracion(baneco_cuenta="", baneco_usuario=" "))
    assert str(error.value).endswith("BANECO_USUARIO, BANECO_CUENTA.")
    with pytest.raises(ConfiguracionInvalida) as error:
        validar(configuracion(baneco_llave_aes="1" * 31))
    assert str(error.value) == "BANECO_LLAVE_AES debe tener 32 caracteres."
    # El mensaje nunca trae valores.
    assert "1111" not in str(error.value)
    assert "**" in repr(configuracion())
    assert LLAVE not in repr(configuracion())


# --- Token ---------------------------------------------------------------------------------------


def test_pu_baneco_03_el_token_se_reutiliza_y_se_renueva_5_minutos_antes_de_vencer():
    pasarela, banco, reloj = armar()
    generar(pasarela)
    generar(pasarela)
    assert banco.autenticaciones == 1
    reloj.ahora += 24 * 60  # faltan 6 minutos: sigue vigente
    generar(pasarela)
    assert banco.autenticaciones == 1
    reloj.ahora += 2 * 60  # faltan 4 minutos: se renueva antes de usarlo
    generar(pasarela)
    assert banco.autenticaciones == 2


def test_pu_baneco_04_ante_un_401_renueva_el_token_y_reintenta_una_sola_vez():
    pasarela, banco, _ = armar()
    generar(pasarela)
    banco.rechazar_siguientes = 1
    assert generar(pasarela).qr_id
    assert banco.autenticaciones == 2
    banco.rechazar_siguientes = 2
    with pytest.raises(BancoNoDisponible) as error:
        generar(pasarela)
    assert str(error.value) == "generar QR: HTTP 401"


# --- Generar, estado, anular y conciliación ------------------------------------------------------


def test_pu_baneco_05_genera_el_qr_con_la_cuenta_cifrada_y_el_monto_de_2_decimales():
    pasarela, banco, _ = armar()
    qr = generar(pasarela, "75.5")
    assert (qr.id_transaccion, qr.imagen, qr.vence) == ("ST-PRUEBA1", PNG, date(2026, 11, 11))
    enviado = banco.qrs[qr.qr_id]
    assert (enviado["amount"], enviado["dueDate"]) == (Decimal("75.5"), "2026-11-11")
    assert enviado["description"] == "SkillTrack-Piano – Plan Docente"


def test_pu_baneco_06_estado_pendiente_pagado_y_anulado_leidos_sin_distinguir_mayusculas():
    pasarela, banco, _ = armar()
    qr = generar(pasarela)
    assert pasarela.consultar(qr.qr_id).estado == "pendiente"
    banco.pagar(qr.qr_id)
    estado = pasarela.consultar(qr.qr_id)
    assert estado.estado == "pagado"
    [pago] = estado.pagos
    assert (pago.qr_id, pago.monto, pago.moneda) == (qr.qr_id, Decimal("50.00"), "BOB")
    # Solo esos campos: nada de quien paga.
    assert set(vars(pago)) == {"qr_id", "monto", "moneda", "fecha", "hora"}
    otro = pasarela.generar_qr(
        id_transaccion="ST-2", monto_bs=Decimal(1), descripcion="d", vence=date(2026, 11, 11)
    )
    pasarela.cancelar(otro.qr_id)
    assert pasarela.consultar(otro.qr_id).estado == "anulado"


def test_pu_baneco_07_estado_y_pagados_usan_primero_la_forma_del_manual_y_lo_registran(caplog):
    pasarela, banco, _ = armar()
    qr = generar(pasarela)
    with caplog.at_level(logging.INFO, logger="app.pagos.baneco"):
        assert pasarela.consultar(qr.qr_id).estado == "pendiente"
        pasarela.consultar(qr.qr_id)
    assert pasarela.variante_estado == "manual"
    assert caplog.messages == ["Estado del QR: funciona la variante manual"]
    banco.pagar(qr.qr_id)
    assert [p.qr_id for p in pasarela.pagos_del_dia(date(2026, 11, 10))] == [qr.qr_id]
    assert pasarela.variante_pagados == "manual"
    # Con la forma del manual respondiendo, la v2 nunca se pide.
    assert not [llamada for llamada in banco.llamadas if "/v2/" in llamada]


@pytest.mark.parametrize("codigo", [404, 405])
def test_pu_baneco_12_si_la_forma_del_manual_no_existe_usa_la_v2_y_la_recuerda(codigo):
    pasarela, banco, _ = armar()
    banco.manual = codigo
    qr = generar(pasarela)
    for _ in range(3):
        assert pasarela.consultar(qr.qr_id).estado == "pendiente"
    assert pasarela.variante_estado == "v2"
    # La forma del manual se prueba una sola vez; después, directo a la v2.
    assert banco.llamadas.count("GET api/qrsimple/statusQR") == 1
    banco.pagar(qr.qr_id)
    assert [p.qr_id for p in pasarela.pagos_del_dia(date(2026, 11, 10))] == [qr.qr_id]
    assert pasarela.variante_pagados == "v2"
    assert banco.autenticaciones == 1


def test_pu_baneco_13_un_401_con_token_recien_renovado_es_ruta_no_disponible_sin_reautenticar():
    # Token ya usado: ante el 401 se renueva una vez; si el 401 se repite, la forma del manual no
    # está disponible y se pasa a la v2 sin volver a autenticar, ni ahora ni en las siguientes.
    pasarela, banco, reloj = armar()
    qr = generar(pasarela)
    banco.manual = 401
    for _ in range(5):
        assert pasarela.consultar(qr.qr_id).estado == "pendiente"
    assert pasarela.variante_estado == "v2"
    assert banco.autenticaciones == 2
    assert banco.llamadas.count("GET api/qrsimple/statusQR") == 2

    # Token recién obtenido: un 401 ya es "ruta no disponible"; no se renueva.
    cliente = httpx.Client(transport=httpx.MockTransport(banco.atender))
    otra = PasarelaBaneco(configuracion(), cliente=cliente, reloj=reloj)
    assert otra.consultar(qr.qr_id).estado == "pendiente"
    assert (otra.variante_estado, banco.autenticaciones) == ("v2", 3)

    # Las dos formas con 401: error, con una sola renovación; al volver la v2, sin autenticar.
    pasarela, banco, reloj = armar()
    qr = generar(pasarela)
    banco.v2 = 401
    banco.manual = 401
    with pytest.raises(BancoNoDisponible) as error:
        pasarela.consultar(qr.qr_id)
    assert str(error.value) == "estado del QR: HTTP 401"
    assert banco.autenticaciones == 2
    banco.v2 = 200
    for _ in range(5):
        assert pasarela.consultar(qr.qr_id).estado == "pendiente"
    assert pasarela.variante_estado == "v2"
    assert banco.autenticaciones == 2
    # Al acercarse el vencimiento, el token se renueva como siempre.
    reloj.ahora += 26 * 60
    assert pasarela.consultar(qr.qr_id).estado == "pendiente"
    assert banco.autenticaciones == 3


def test_pu_baneco_08_banco_caido_o_con_error_sin_filtrar_secretos(caplog):
    pasarela, banco, _ = armar()
    with caplog.at_level(logging.DEBUG):
        qr = generar(pasarela)
        banco.caido = True
        with pytest.raises(BancoNoDisponible) as caido:
            pasarela.consultar(qr.qr_id)
        banco.caido = False
        with pytest.raises(BancoNoDisponible) as rechazo:
            pasarela.consultar("QR-INEXISTENTE")
    assert str(caido.value) == "estado del QR: sin respuesta del banco"
    # Solo el responseCode, nunca el cuerpo ("no existe").
    assert str(rechazo.value) == "estado del QR: responseCode 3"
    textos = caplog.text + str(caido.value) + str(rechazo.value)
    token = next(iter(banco._tokens))
    for secreto in (*SECRETOS.values(), token, PNG):
        if secreto.startswith("https://"):
            continue
        assert secreto not in textos


def test_pu_baneco_09_la_api_no_arranca_con_baneco_sin_sus_variables(monkeypatch):
    from app.main import create_app

    monkeypatch.setenv("PAGOS_PROVEEDOR", "baneco")
    # Vacías en el entorno: tienen prioridad sobre cualquier .env local.
    for nombre in ("BANECO_API_URL", "BANECO_USUARIO", "BANECO_CONTRASENA", "BANECO_CUENTA"):
        monkeypatch.setenv(nombre, "")
    monkeypatch.setenv("BANECO_LLAVE_AES", LLAVE)
    with pytest.raises(ConfiguracionInvalida) as error:
        create_app()
    assert str(error.value) == (
        "PAGOS_PROVEEDOR=baneco, pero faltan estas variables: BANECO_API_URL, BANECO_USUARIO, "
        "BANECO_CONTRASENA, BANECO_CUENTA."
    )
    monkeypatch.setenv("PAGOS_PROVEEDOR", "otro")
    with pytest.raises(ConfiguracionInvalida):
        create_app()


def test_pu_baneco_10_el_comando_manual_guarda_el_png_y_dice_la_variante(tmp_path):
    from datetime import UTC, datetime

    from scripts.baneco_probar import anular, probar

    pasarela, banco, _ = armar()
    banco.v2 = 404
    lineas: list[str] = []
    esperas: list[float] = []

    def esperar(segundos: float) -> None:
        esperas.append(segundos)
        if len(esperas) == 2:
            banco.pagar(next(iter(banco.qrs)))

    estado = probar(
        pasarela,
        Decimal("1"),
        tmp_path,
        datetime(2026, 11, 10, 12, tzinfo=UTC),
        esperar=esperar,
        salida=lineas.append,
    )
    assert estado == "pagado"
    [png] = tmp_path.glob("qr-PRUEBA-*.png")
    assert png.read_bytes().startswith(b"\x89PNG")
    assert lineas[2:] == [
        "pendiente",
        "pendiente",
        "PAGADO",
        "Variante de la consulta de estado que funcionó: manual",
    ]
    assert esperas == [5, 5]
    [(qr_id, enviado)] = banco.qrs.items()
    assert (enviado["amount"], enviado["dueDate"]) == (Decimal("1"), "2026-11-11")
    # Nada secreto en la salida.
    assert not any(s in "\n".join(lineas) for s in (LLAVE, SECRETOS["baneco_cuenta"], PNG))
    anular(pasarela, qr_id, salida=lineas.append)
    assert banco.qrs[qr_id]["estado"] == 9


def test_pu_baneco_11_si_la_autenticacion_falla_el_comando_muestra_message_y_responsecode(
    tmp_path,
):
    from datetime import UTC, datetime

    from scripts.baneco_probar import informar_error, probar

    _, banco, reloj = armar()
    cliente = httpx.Client(transport=httpx.MockTransport(banco.atender))
    mala = PasarelaBaneco(configuracion(baneco_contrasena="otra"), cliente=cliente, reloj=reloj)
    with pytest.raises(BancoNoDisponible) as rechazo:
        probar(mala, Decimal("1"), tmp_path, datetime(2026, 11, 10, 12, tzinfo=UTC))
    # El mensaje de la excepción (el que llega al registro de la API) no cambia.
    assert str(rechazo.value) == "autenticación: responseCode 1"
    lineas: list[str] = []
    informar_error(rechazo.value, lineas.append)
    assert lineas == [
        "El banco no respondió como se esperaba: autenticación: responseCode 1",
        "Respuesta del banco: responseCode 1, message: credenciales",
    ]

    # HTTP 401 o 200 sin token: solo message y responseCode, nunca el resto del cuerpo.
    for estado, cuerpo, error in (
        (401, {"responseCode": 98, "message": "IP no autorizada", "otro": "X"}, "HTTP 401"),
        (200, {"responseCode": 0, "message": "sin sesion", "detalle": "X"}, "sin token"),
    ):
        falso = httpx.Client(
            transport=httpx.MockTransport(lambda _r, e=estado, c=cuerpo: httpx.Response(e, json=c))
        )
        pasarela = PasarelaBaneco(configuracion(), cliente=falso, reloj=reloj)
        with pytest.raises(BancoNoDisponible) as fallo:
            probar(pasarela, Decimal("1"), tmp_path, datetime(2026, 11, 10, 12, tzinfo=UTC))
        assert str(fallo.value) == f"autenticación: {error}"
        lineas = []
        informar_error(fallo.value, lineas.append)
        texto = "\n".join(lineas)
        assert f"responseCode {cuerpo['responseCode']}, message: {cuerpo['message']}" in texto
        assert "X" not in texto.replace("HTTP", "")
        for secreto in SECRETOS.values():
            if not secreto.startswith("https://"):
                assert secreto not in texto
