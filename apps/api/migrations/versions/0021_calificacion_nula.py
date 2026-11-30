"""intento.calificacion: sin calificación es NULL de SQL; la vista de progreso solo lee arreglos

Un intento evaluado sin reglas vigentes llegaba con calificación nula y se guardaba como el JSON
null. La vista v_progreso_estudiante lo dejaba pasar (no es NULL de SQL) y jsonb_array_elements
fallaba con "cannot extract elements from a scalar": "Mi progreso" respondía 500.

Revision ID: 0021
Revises: 0020
Create Date: 2026-11-30
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0021"
down_revision: str | Sequence[str] | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

VISTA = """
    CREATE OR REPLACE VIEW app.v_progreso_estudiante AS
    SELECT i.estudiante_id,
           date_trunc('week', i.iniciado_en AT TIME ZONE 'America/La_Paz')::date AS semana,
           c->>'clase' AS clase,
           count(*) AS intentos,
           round(avg((c->>'pct')::numeric), 1) AS pct_promedio
    FROM app.intento i
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(i.calificacion) = 'array' THEN i.calificacion ELSE '[]'::jsonb END
    ) c
    WHERE i.estado = 'evaluado' AND c->>'pct' IS NOT NULL
    GROUP BY i.estudiante_id, semana, c->>'clase'
"""

VISTA_ANTERIOR = """
    CREATE OR REPLACE VIEW app.v_progreso_estudiante AS
    SELECT i.estudiante_id,
           date_trunc('week', i.iniciado_en AT TIME ZONE 'America/La_Paz')::date AS semana,
           c->>'clase' AS clase,
           count(*) AS intentos,
           round(avg((c->>'pct')::numeric), 1) AS pct_promedio
    FROM app.intento i
    CROSS JOIN LATERAL jsonb_array_elements(i.calificacion) c
    WHERE i.estado = 'evaluado' AND i.calificacion IS NOT NULL AND c->>'pct' IS NOT NULL
    GROUP BY i.estudiante_id, semana, c->>'clase'
"""


def upgrade() -> None:
    op.execute(
        "UPDATE app.intento SET calificacion = NULL WHERE jsonb_typeof(calificacion) = 'null'"
    )
    op.execute(VISTA)


def downgrade() -> None:
    op.execute(VISTA_ANTERIOR)
