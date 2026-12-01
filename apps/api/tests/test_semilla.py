from datetime import date

from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.modules.attempts.models import Intento
from app.modules.identity.models import Usuario
from app.semilla import (
    MARCA_DEMO,
    sembrar,
    sembrar_intentos_demo,
    sembrar_planes,
    sembrar_superadmin,
)
from tests.conftest import Reloj


def test_pu_api_09_la_semilla_de_demostracion_es_completa_e_idempotente(
    db: Session, cliente: TestClient, reloj: Reloj
):
    hoy = date(2026, 11, 10)
    assert sembrar(db, "clave-demo-larga", hoy) is True
    assert sembrar(db, "clave-demo-larga", hoy) is False
    assert db.scalar(select(func.count()).select_from(Usuario)) == 8
    # El superadministrador publica la referencia y las reglas; no pertenece a ninguna institución.
    superadmin = db.scalars(select(Usuario).where(Usuario.superadmin)).one()
    assert superadmin.username == "superadmin.demo"

    docente = db.scalars(select(Usuario).where(Usuario.username == "docente.demo")).one()
    nombres = [e["usuario"] for e in como_con(cliente, docente).get("/api/mis-estudiantes").json()]
    assert sorted(nombres) == ["estudiante.demo", "estudiante2.demo"]

    ana = db.scalars(select(Usuario).where(Usuario.username == "estudiante.demo")).one()
    tareas = como_con(cliente, ana).get("/api/mis-tareas").json()
    assert [t["estado"] for t in tareas].count("Vencida") == 1
    assert sum(len(t["observaciones"]) for t in tareas) >= 3


def como_con(cliente: TestClient, usuario: Usuario) -> TestClient:
    cliente.cookies.clear()
    respuesta = cliente.post(
        "/api/auth/login", json={"usuario": usuario.username, "clave": "clave-demo-larga"}
    )
    assert respuesta.status_code == 200, respuesta.text
    return cliente


def test_pu_api_11_la_semilla_agrega_intentos_de_demostracion_marcados_en_varias_semanas(
    db: Session, cliente: TestClient, reloj: Reloj
):
    hoy = date(2026, 11, 10)
    sembrar(db, "clave-demo-larga", hoy)
    creados = sembrar_intentos_demo(db, hoy)
    assert creados > 0
    assert sembrar_intentos_demo(db, hoy) == 0

    intentos = list(db.scalars(select(Intento)))
    assert len(intentos) == creados
    # Todos marcados como datos de demostración y fuera del conteo de las tareas.
    assert {i.clase_dispositivo for i in intentos} == {MARCA_DEMO}
    assert {i.version_nucleo for i in intentos} == {MARCA_DEMO}
    assert not any(i.cuenta_para_tarea for i in intentos)

    # Los tres estudiantes demo tienen intentos: los dos grupos y las tres fichas tienen gráficos.
    estudiantes = {
        u: db.scalars(select(Usuario).where(Usuario.username == u)).one()
        for u in ("estudiante.demo", "estudiante2.demo", "estudiante3.demo")
    }
    assert {i.estudiante_id for i in intentos} == {e.id for e in estudiantes.values()}
    for estudiante in estudiantes.values():
        semanas = como_con(cliente, estudiante).get("/api/tableros/mi-progreso").json()["semanas"]
        assert len({s["semana"] for s in semanas}) >= 4

    for docente, alumnos in (
        ("docente.demo", ("estudiante.demo", "estudiante2.demo")),
        ("docente2.demo", ("estudiante3.demo",)),
    ):
        usuario = db.scalars(select(Usuario).where(Usuario.username == docente)).one()
        grupo = como_con(cliente, usuario).get("/api/tableros/mi-grupo").json()
        considerados = {
            e["estudiante_id"]: e["intentos_considerados"] for e in grupo["estudiantes"]
        }
        assert considerados == {estudiantes[a].id: 10 for a in alumnos}


def test_pu_api_13_la_semilla_crea_al_superadmin_aunque_la_demostracion_ya_existiera(
    db: Session, reloj: Reloj
):
    hoy = date(2026, 11, 10)
    sembrar(db, "clave-demo-larga", hoy)
    # Base de una versión anterior: la demostración existe, pero sin superadministrador.
    db.execute(delete(Usuario).where(Usuario.superadmin))
    db.commit()
    assert sembrar(db, "clave-demo-larga", hoy) is False
    assert db.scalars(select(Usuario.username).where(Usuario.superadmin)).all() == [
        "superadmin.demo"
    ]
    assert sembrar_superadmin(db, "clave-demo-larga") is False


def test_pu_api_12_la_semilla_carga_los_planes_sin_precios_ni_limites_inventados(
    db: Session, cliente: TestClient
):
    assert sembrar_planes(db) == 3
    assert sembrar_planes(db) == 0
    planes = cliente.get("/api/planes").json()
    assert [p["nombre"] for p in planes] == ["Docente", "Institución", "Convenio especial"]
    assert {p["precio_bs"] for p in planes} == {None}
    assert {p["limite_docentes"] for p in planes} == {None}
    assert {p["limite_estudiantes"] for p in planes} == {None}
    assert [p["destacado"] for p in planes] == [False, True, False]
