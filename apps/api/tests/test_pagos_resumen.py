from datetime import UTC, datetime
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.plans.models import PagoQr
from tests import escenario, fabricas
from tests.conftest import como
from tests.test_pa_hu40 import _datos, _institucion, _plan, _registrar, _suscripcion


def _pago(db: Session, suscripcion_id: int, n: int, monto: str, estado: str, confirmado):
    db.add(
        PagoQr(
            suscripcion_id=suscripcion_id,
            monto_bs=Decimal(monto),
            id_transaccion=f"ST-RESUMEN-{n}",
            qr_id=f"QR-RESUMEN-{n}",
            estado=estado,
            creado_en=datetime(2026, 10, 1, tzinfo=UTC),
            confirmado_en=confirmado,
        )
    )


def test_pu_pagos_01_resumen_del_mes_con_los_pagos_confirmados_en_hora_de_la_paz(
    cliente: TestClient, db: Session
):
    # El reloj de las pruebas marca el 2026-11-10: el mes es noviembre de 2026.
    plan = _plan(db)
    assert _registrar(cliente, _datos(plan.id)).status_code == 201
    s = _suscripcion(db, _institucion(db, "rosa.mendoza"))
    _pago(db, s.id, 1, "50.00", "pagado", datetime(2026, 11, 5, 15, tzinfo=UTC))
    _pago(db, s.id, 2, "25.50", "pagado", datetime(2026, 11, 30, 23, tzinfo=UTC))
    # 2026-11-01 03:30 UTC es todavía 31 de octubre en La Paz: no cuenta.
    _pago(db, s.id, 3, "99.00", "pagado", datetime(2026, 11, 1, 3, 30, tzinfo=UTC))
    # Pendiente o anulado: no es un pago.
    _pago(db, s.id, 4, "10.00", "pendiente", None)
    _pago(db, s.id, 5, "10.00", "anulado", None)
    db.commit()

    superadmin = fabricas.usuario(db, "super.resumen", superadmin=True)
    r = como(cliente, superadmin).get("/api/admin/pagos/resumen")
    assert r.status_code == 200, r.text
    assert r.json() == {"mes": "2026-11", "pagos": 2, "total_bs": 75.5}


def test_pu_pagos_02_el_resumen_de_pagos_es_solo_del_superadministrador(
    cliente: TestClient, db: Session
):
    e = escenario.crear(db)
    for usuario in (e.admin_a, e.docente_a, e.estudiante_a, e.docente_b):
        r = como(cliente, usuario).get("/api/admin/pagos/resumen")
        assert r.status_code == 403, usuario.username
    cliente.cookies.clear()
    assert cliente.get("/api/admin/pagos/resumen").status_code == 401
