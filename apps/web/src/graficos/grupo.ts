import type { EstudianteDelGrupo, IntentoGuardado, SemanaDeProgreso } from "@skilltrack/contracts";
import { CLASES, nivelPrm22, type Clase } from "@skilltrack/core";
import { NOMBRE_INDICADOR, NOMBRE_NIVEL, NOMBRE_VARIABLE } from "../captura/resultados.ts";
import { progresoSemanal } from "./datos.ts";
import { escalonDeCalor } from "./intentos.ts";

/**
 * Datos de la cuadrícula de Mi grupo y de la ficha (diseño v3). Sin rankings (DM-17, HU-15): se
 * ordena solo por nombre y el filtro elige a quiénes tienen un error, sin ordenarlos por él.
 */

export type Orden = "az" | "za";

export function ordenarYFiltrar(
  estudiantes: readonly EstudianteDelGrupo[],
  orden: Orden,
  conError: Clase | null,
): EstudianteDelGrupo[] {
  const comparar = new Intl.Collator("es", { sensitivity: "base" }).compare;
  return estudiantes
    .filter((e) => conError === null || e.errores.some((x) => x.clase === conError))
    .sort((a, b) =>
      orden === "az"
        ? comparar(a.nombre_visible, b.nombre_visible)
        : comparar(b.nombre_visible, a.nombre_visible),
    );
}

export interface CeldaError {
  /** "En 7 de 10" o "—": el valor escrito, siempre visible. */
  texto: string;
  indicadores: string;
  /** Tono (0–4), que acompaña al texto; nunca lo reemplaza. */
  escalon: 0 | 1 | 2 | 3 | 4;
  /** Texto del tooltip. */
  detalle: string;
}

export function celdaDeError(e: EstudianteDelGrupo, clase: Clase): CeldaError {
  const error = e.errores.find((x) => x.clase === clase);
  const n = e.intentos_considerados;
  const variable = NOMBRE_VARIABLE[clase];
  if (!error) {
    return {
      texto: "—",
      indicadores: "",
      escalon: 0,
      detalle: `${e.nombre_visible} · ${variable}: sin el error en sus últimos ${n} intentos`,
    };
  }
  const indicadores = error.indicadores
    .map((i) => NOMBRE_INDICADOR[i as keyof typeof NOMBRE_INDICADOR] ?? i)
    .join(", ");
  return {
    texto: `En ${error.intentos_con_error} de ${n}`,
    indicadores,
    escalon: escalonDeCalor(error.intentos_con_error, n),
    detalle: `${e.nombre_visible} · ${variable}: en ${error.intentos_con_error} de sus últimos ${n} intentos${indicadores ? ` (${indicadores})` : ""}`,
  };
}

export interface CeldaTendencia {
  /** "% de la última semana" o "—". */
  texto: string;
  nivel: "logrado" | "en-desarrollo" | "por-mejorar" | "no-evaluado";
  cambio: string | null;
  /** Valores semanales, del más antiguo al más reciente: "70 %, 80 %, 95 %". */
  serie: string;
  detalle: string;
}

function cambioEntre(actual: number, anterior: number | undefined): string | null {
  if (anterior === undefined) return null;
  const d = Math.round((actual - anterior) * 10) / 10;
  if (d === 0) return "igual que la semana anterior";
  const puntos = Math.abs(d) === 1 ? "punto" : "puntos";
  return d > 0 ? `sube ${d} ${puntos}` : `baja ${-d} ${puntos}`;
}

/** Una celda por variable: % de la última semana con dato, su nivel (PRM-22) y la serie. */
export function celdasDeTendencia(
  intentos: readonly IntentoGuardado[],
  nombre: string,
): Record<Clase, CeldaTendencia> {
  return celdasDesdeSemanas(progresoSemanal(intentos), nombre);
}

/** Lo mismo, a partir de las semanas ya agregadas (Mi progreso del estudiante). */
export function celdasDesdeSemanas(
  semanas: readonly SemanaDeProgreso[],
  nombre: string,
): Record<Clase, CeldaTendencia> {
  return Object.fromEntries(
    CLASES.map((c) => {
      const valores = semanas.filter((s) => s.clase === c).map((s) => s.pct_promedio);
      const variable = NOMBRE_VARIABLE[c];
      if (valores.length === 0) {
        const vacia: CeldaTendencia = {
          texto: "—",
          nivel: "no-evaluado",
          cambio: null,
          serie: "",
          detalle: `${nombre} · ${variable}: sin datos.`,
        };
        return [c, vacia];
      }
      const ultimo = valores.at(-1)!;
      const nivel = nivelPrm22(ultimo);
      const cambio = cambioEntre(ultimo, valores.at(-2));
      const serie = valores.map((v) => `${v} %`).join(", ");
      const celda: CeldaTendencia = {
        texto: `${ultimo} %`,
        nivel,
        cambio,
        serie,
        detalle: `${nombre} · ${variable} por semana: ${serie}. Última: ${ultimo} % (${NOMBRE_NIVEL[nivel]})${cambio ? `, ${cambio}` : ""}.`,
      };
      return [c, celda];
    }),
  ) as Record<Clase, CeldaTendencia>;
}
