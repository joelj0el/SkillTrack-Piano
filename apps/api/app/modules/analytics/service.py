"""Tableros descriptivos (HU-15): se leen de las vistas; nada se ordena ni compara por desempeño."""

from datetime import date

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.contracts_gen.mi_grupo import ErrorRecurrente, EstudianteDelGrupo, MiGrupo
from app.contracts_gen.mi_progreso import MiProgreso, SemanaDeProgreso
from app.modules.identity.models import Usuario


def progreso(db: Session, estudiante_id: int) -> MiProgreso:
    filas = db.execute(
        text(
            "SELECT semana, clase, intentos, pct_promedio FROM app.v_progreso_estudiante "
            "WHERE estudiante_id = :id ORDER BY semana, clase"
        ),
        {"id": estudiante_id},
    ).mappings()
    return MiProgreso(semanas=[SemanaDeProgreso.model_validate(dict(f)) for f in filas])


# Como app.v_errores_recurrentes, pero numerando solo los intentos de un ejercicio.
ERRORES_DE_UN_EJERCICIO = """(
  WITH ordenados AS (
    SELECT i.id AS intento_id, i.estudiante_id, i.indicadores_deficientes,
           row_number() OVER (PARTITION BY i.estudiante_id
                              ORDER BY i.iniciado_en DESC, i.id DESC) AS orden
    FROM app.intento i
    JOIN app.version_ejercicio v ON v.id = i.version_ejercicio_id
    JOIN app.ejercicio e ON e.id = v.ejercicio_id
    WHERE i.estado = 'evaluado' AND i.indicadores_deficientes IS NOT NULL
      AND e.codigo = :ejercicio
  )
  SELECT o.estudiante_id, o.intento_id, o.orden,
         'ER-' || substr(d.indicador, 5, 1) AS clase, d.indicador
  FROM ordenados o
  LEFT JOIN LATERAL unnest(o.indicadores_deficientes) AS d(indicador) ON true
) AS errores"""


def grupo(
    db: Session, docente_id: int, hoy: date, ultimos: int, ejercicio: str | None = None
) -> MiGrupo:
    db.execute(text("SELECT set_config('app.hoy', :hoy, true)"), {"hoy": hoy.isoformat()})
    ids = list(
        db.scalars(
            text("SELECT estudiante_id FROM app.v_grupo_docente WHERE docente_id = :d"),
            {"d": docente_id},
        )
    )
    if not ids:
        return MiGrupo(ultimos=ultimos, estudiantes=[])
    fuente = "app.v_errores_recurrentes" if ejercicio is None else ERRORES_DE_UN_EJERCICIO
    parametros = {"ids": ids, "n": ultimos, "ejercicio": ejercicio}
    considerados = dict(
        db.execute(
            text(
                f"SELECT estudiante_id, count(DISTINCT intento_id) FROM {fuente} "
                "WHERE estudiante_id = ANY(:ids) AND orden <= :n GROUP BY estudiante_id"
            ),
            parametros,
        ).all()
    )
    errores: dict[int, list[ErrorRecurrente]] = {}
    filas = db.execute(
        text(
            "SELECT estudiante_id, clase, count(DISTINCT intento_id) AS intentos_con_error, "
            "array_agg(DISTINCT indicador ORDER BY indicador) AS indicadores "
            f"FROM {fuente} "
            "WHERE estudiante_id = ANY(:ids) AND orden <= :n AND clase IS NOT NULL "
            "GROUP BY estudiante_id, clase ORDER BY clase"
        ),
        parametros,
    ).mappings()
    for f in filas:
        errores.setdefault(f["estudiante_id"], []).append(
            ErrorRecurrente(
                clase=f["clase"],
                intentos_con_error=f["intentos_con_error"],
                indicadores=f["indicadores"],
            )
        )
    # Orden alfabético por nombre: nunca por la cantidad de errores (sin rankings).
    usuarios = db.scalars(
        select(Usuario).where(Usuario.id.in_(ids)).order_by(Usuario.nombre_visible, Usuario.id)
    )
    return MiGrupo(
        ultimos=ultimos,
        estudiantes=[
            EstudianteDelGrupo(
                estudiante_id=u.id,
                nombre_visible=u.nombre_visible,
                intentos_considerados=considerados.get(u.id, 0),
                errores=errores.get(u.id, []),
            )
            for u in usuarios
        ],
    )
