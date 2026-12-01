import type { NotaEsperada } from "@skilltrack/core";
import { ESPACIO, disponer } from "./pentagrama.ts";

// Claves dibujadas con trazos propios (sin fuentes musicales): sol y fa, en unidades del espacio.
const CLAVE_SOL =
  "M 13 58 Q 6 60 5 55 Q 5 50 11 51 L 14 -6 Q 16 -14 20 -8 Q 23 0 9 12 Q -1 22 3 32 " +
  "Q 7 40 15 38 Q 23 35 20 28 Q 17 22 11 25 Q 7 28 10 32";
const CLAVE_FA = "M 5 10 Q 9 0 17 4 Q 23 10 17 22 Q 11 31 3 36";

interface Props {
  notas: readonly NotaEsperada[];
  tonalidad: string;
  compas: string;
  titulo: string;
}

/** Partitura sencilla en SVG propio a partir de las notas del catálogo. */
export function Pentagrama({ notas, tonalidad, compas, titulo }: Props) {
  const d = disponer(notas, tonalidad, compas);
  const primera = d.pentagramas[0]!.arriba;
  const ultima = d.pentagramas.at(-1)!.arriba + 4 * ESPACIO;
  return (
    <svg
      className="pentagrama"
      viewBox={`0 0 ${d.ancho} ${d.alto}`}
      width={d.ancho}
      height={d.alto}
      aria-hidden="true"
      data-pentagrama={titulo}
    >
      {d.pentagramas.map((p) => (
        <g key={p.mano} data-pentagrama-mano={p.mano}>
          {[0, 1, 2, 3, 4].map((l) => (
            <line
              key={l}
              className="pentagrama-linea"
              x1={0}
              x2={d.ancho}
              y1={p.arriba + l * ESPACIO}
              y2={p.arriba + l * ESPACIO}
            />
          ))}
          <path
            className="pentagrama-clave"
            transform={`translate(4 ${p.arriba})`}
            d={p.mano === "MD" ? CLAVE_SOL : CLAVE_FA}
          />
          {p.mano === "MI" && (
            <>
              <circle className="pentagrama-relleno" cx={4 + 5} cy={p.arriba + 10} r={3} />
              <circle className="pentagrama-relleno" cx={4 + 24} cy={p.arriba + 6} r={1.6} />
              <circle className="pentagrama-relleno" cx={4 + 24} cy={p.arriba + 14} r={1.6} />
            </>
          )}
          <text className="pentagrama-compas" x={d.compas.x} y={p.arriba + 2 * ESPACIO - 1}>
            {d.compas.numerador}
          </text>
          <text className="pentagrama-compas" x={d.compas.x} y={p.arriba + 4 * ESPACIO - 1}>
            {d.compas.denominador}
          </text>
        </g>
      ))}
      {d.armadura.map((a, i) => (
        <text key={i} className="pentagrama-alteracion" x={a.x} y={a.y + 4}>
          {a.signo}
        </text>
      ))}
      <line className="pentagrama-linea" x1={0.5} x2={0.5} y1={primera} y2={ultima} />
      {d.lineasDivisorias.map((x) => (
        <line key={x} className="pentagrama-linea" x1={x} x2={x} y1={primera} y2={ultima} />
      ))}
      {d.notas.map((n) => (
        <g key={`${n.mano}-${n.idx}`} data-nota={n.nombre}>
          {n.adicionales.map((y) => (
            <line
              key={y}
              className="pentagrama-linea"
              x1={n.x - ESPACIO}
              x2={n.x + ESPACIO}
              y1={y}
              y2={y}
            />
          ))}
          {n.accidente && (
            <text className="pentagrama-alteracion" x={n.x - 2 * ESPACIO} y={n.y + 4}>
              {n.accidente}
            </text>
          )}
          <ellipse
            className="pentagrama-relleno"
            cx={n.x}
            cy={n.y}
            rx={ESPACIO / 2 + 1}
            ry={ESPACIO / 2 - 0.5}
            transform={`rotate(-20 ${n.x} ${n.y})`}
          />
          <line
            className="pentagrama-plica"
            x1={n.plica.x}
            x2={n.plica.x}
            y1={n.plica.y1}
            y2={n.plica.y2}
          />
        </g>
      ))}
      {d.barras.map((b, i) => (
        <g key={i}>
          <rect
            className="pentagrama-relleno"
            x={b.x1 - 0.75}
            y={b.y - (b.sentido === 1 ? 0 : 3)}
            width={b.x2 - b.x1 + 1.5}
            height={3}
          />
          <rect
            className="pentagrama-relleno"
            x={b.x1 - 0.75}
            y={b.y + b.sentido * 5 - (b.sentido === 1 ? 0 : 3)}
            width={b.x2 - b.x1 + 1.5}
            height={3}
          />
        </g>
      ))}
      {d.digitacion.map((f, i) => (
        <text key={i} className="pentagrama-dedo" x={f.x} y={f.y}>
          {f.dedo}
        </text>
      ))}
    </svg>
  );
}
