import {
  MINIMO_EVALUABLE,
  fraccionEvaluable,
  type Clase,
  type Diagnostico,
  type EventoDiagnosticable,
  type RespuestaAnalisis,
  type ResultadoDiagnostico,
} from "@skilltrack/core";
import type { CalificacionVariable } from "@skilltrack/contracts";

/** Nombres de la taxonomía v0.1 (indicadores para el estudiante). */
export const NOMBRE_INDICADOR: Record<string, string> = {
  "IND-A1": "Tecla equivocada",
  "IND-B1": "Cambio de tempo (aceleras o frenas)",
  "IND-B2": "Tropiezo o pausa",
  "IND-B3": "Manos desfasadas",
  "IND-C1": "Dedo incorrecto",
  "IND-D1": "Dedo al fondo de la tecla",
  "IND-D2": "Dedo en el borde delantero",
  "IND-E1": "Dedos sin curvatura",
  "IND-F1": "Muñeca rígida",
  "IND-F2": "Dedos libres encogidos",
  "IND-F3": "Dedo libre levantado",
  "IND-F4": "Pulgar rígido",
};

/** Cada clase de error se califica como una variable con nombre neutro. */
export const NOMBRE_VARIABLE: Record<Clase, string> = {
  "ER-A": "Notas",
  "ER-B": "Ritmo",
  "ER-C": "Digitación",
  "ER-D": "Lugar del dedo en la tecla",
  "ER-E": "Curvatura de los dedos",
  "ER-F": "Soltura de mano y muñeca",
};

export const NOMBRE_NIVEL: Record<CalificacionVariable["nivel"], string> = {
  logrado: "Logrado",
  "en-desarrollo": "En desarrollo",
  "por-mejorar": "Por mejorar",
  "no-evaluado": "No evaluado",
};

/** HU-30: indicadores que la regla detectó, para que el docente los vea sin repetir el análisis. */
export function indicadoresDeficientes(
  diagnostico: ResultadoDiagnostico | null,
  evaluable: boolean,
): string[] | null {
  if (!diagnostico || !evaluable) return null;
  return Object.entries(diagnostico.indicadores)
    .filter(([, e]) => e.estado === "detectado")
    .map(([codigo]) => codigo)
    .sort();
}

/** Orden de criticidad (§4.2, propuesta): la primera clase detectada es la corrección principal. */
const CRITICIDAD = ["ER-B", "ER-A", "ER-E", "ER-C", "ER-F", "ER-D"];

export function ordenarPorCriticidad(diagnosticos: readonly Diagnostico[]): Diagnostico[] {
  return [...diagnosticos].sort(
    (a, b) =>
      CRITICIDAD.indexOf(a.clase) - CRITICIDAD.indexOf(b.clase) ||
      b.eventos.length - a.eventos.length ||
      a.indicador.localeCompare(b.indicador),
  );
}

export type Familia = "correcto" | "nota" | "tiempo" | "mano" | "no-evaluable";

/** Familia de estado de una nota (DS-08): nota (A) · tiempo (B) · mano/dedo (C a F). */
export function familiaDeEvento(
  e: EventoDiagnosticable,
  diagnosticos: readonly Diagnostico[],
): Familia {
  if (e.estado === "no-evaluable") return "no-evaluable";
  const clases = new Set(diagnosticos.filter((d) => d.eventos.includes(e.idx)).map((d) => d.clase));
  if (clases.has("ER-A")) return "nota";
  if (clases.has("ER-B")) return "tiempo";
  if ([...clases].some((c) => ["ER-C", "ER-D", "ER-E", "ER-F"].includes(c))) return "mano";
  return "correcto";
}

/** HU-27: qué hacer cuando el intento no se pudo evaluar. */
export function accionSugerida(motivo: string, eventos: readonly EventoDiagnosticable[]): string {
  if (motivo === "Ejecución incompleta") return "Toca el ejercicio completo, hasta la última nota.";
  const sinEvaluar = eventos.filter(
    (e) => e.estado === "no-evaluable" || e.nota.estado === "dudosa",
  );
  const dudosas = sinEvaluar.filter((e) => e.nota.estado === "dudosa").length;
  if (sinEvaluar.length && dudosas * 2 >= sinEvaluar.length) {
    return "Busca un lugar más silencioso y vuelve a probar el micrófono.";
  }
  return "Vuelve a calibrar el teclado y revisa que tus manos se vean completas.";
}

export const MOTIVO_POCAS_NOTAS = "Menos del 70 % de las notas evaluables";

/**
 * Estado del intento a partir del análisis (PRM-16 v2): cuenta cada nota que resolvió el audio o
 * la visión; con menos del 70 % o una ejecución incompleta, no es evaluable.
 */
export function resumenEvaluable(
  respuesta: RespuestaAnalisis,
  incompleta: boolean,
): { pct: number; ok: boolean; motivo: string | null } {
  const pct = Math.round(fraccionEvaluable(respuesta) * 1000) / 10;
  const ok = pct >= MINIMO_EVALUABLE * 100 && !incompleta;
  return {
    pct,
    ok,
    motivo: ok ? null : incompleta ? "Ejecución incompleta" : MOTIVO_POCAS_NOTAS,
  };
}
