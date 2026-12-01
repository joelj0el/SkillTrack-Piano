/**
 * Ruido de fondo de la grabación y umbrales robustos sobre él (PRM-26, PRM-27).
 *
 * El estadístico de energía de la croma (`cromaEnAtaque`) mide cuánto SUBE la energía entre dos
 * ventanas seguidas; sobre ruido estacionario esa subida tiene una distribución propia del
 * micrófono y de la sala. Una nota se distingue del ruido si su subida queda por encima de la
 * mediana del ruido más k desviaciones robustas (σ̂ = 1,4826 · MAD, que equivale a σ para una
 * distribución normal y no se deja arrastrar por los valores extremos).
 */
import { PARAMETROS_ATAQUES, flujoEspectral } from "./ataques.ts";
import { TAMANO_CROMA, cromaEnAtaque, type Croma } from "./croma.ts";
import { stft } from "./fft.ts";

/**
 * PRM-26 v1: k del umbral robusto. Es el menor valor de una rejilla fijada de antemano con el que,
 * en ruido sintético blanco y coloreado de tres niveles, a lo sumo el 1 % del ruido pasa como nota
 * (PU-audio-26 y 27). La subida de energía del ruido tiene cola larga: 3σ no alcanza.
 */
export const K_RUIDO = 6;
/** Factor que lleva la MAD a la desviación típica de una normal. */
const MAD_A_SIGMA = 1.4826;
/** PRM-27 v1: tramo mínimo de ruido para fijar el umbral (s). */
export const RUIDO_MINIMO_S = 0.5;
/** Posiciones de medida: a lo sumo estas, repartidas en el tramo (acota el cálculo). */
const POSICIONES_MAX = 200;
const PASO_POSICIONES = 256;

export type FuenteRuido = "calibracion" | "previo";

export interface Ruido {
  fuente: FuenteRuido;
  /** Umbral de energía de la croma (PRM-26). */
  energia: number;
  /** Umbral del flujo espectral para aceptar un ataque (mismo criterio). */
  flujo: number;
  /** Energías medidas en el tramo de ruido (para auditar el umbral). */
  energias: number[];
  duracion_s: number;
}

function mediana(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  const o = [...valores].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2;
}

/** Mediana + k · 1,4826 · MAD. */
export function umbralRobusto(valores: readonly number[], k = K_RUIDO): number {
  const centro = mediana(valores);
  const mad = mediana(valores.map((v) => Math.abs(v - centro)));
  return centro + k * MAD_A_SIGMA * mad;
}

/**
 * Mide el ruido de un tramo sin notas (el clip de calibración, con el teclado vacío, o lo que se
 * grabó antes del primer ataque). Devuelve null si el tramo es más corto que PRM-27.
 */
export function medirRuido(senal: Float32Array, tasa: number, fuente: FuenteRuido): Ruido | null {
  const duracion_s = senal.length / tasa;
  if (duracion_s < RUIDO_MINIMO_S || senal.length < 2 * TAMANO_CROMA + PASO_POSICIONES) {
    return null;
  }
  const desde = TAMANO_CROMA;
  const hasta = senal.length - TAMANO_CROMA;
  const paso = Math.max(PASO_POSICIONES, Math.ceil((hasta - desde) / POSICIONES_MAX));
  const energias: number[] = [];
  for (let i = desde; i <= hasta; i += paso) {
    energias.push(cromaEnAtaque(senal, tasa, i / tasa).energia);
  }
  const { tamano, salto } = PARAMETROS_ATAQUES;
  const flujos = Array.from(flujoEspectral(stft(senal, tasa, tamano, salto).cuadros)).slice(1);
  return {
    fuente,
    energia: umbralRobusto(energias),
    flujo: flujos.length ? umbralRobusto(flujos) : 0,
    energias,
    duracion_s,
  };
}

/**
 * Clase de altura dominante si la subida de energía supera el umbral del ruido; si no, o si no
 * hay umbral (no se pudo medir el ruido), null: la nota queda dudosa, nunca incorrecta.
 */
export function claseConUmbral(croma: Croma, umbral: number | null): number | null {
  if (umbral === null || !(croma.energia > umbral)) return null;
  return croma.clases.indexOf(Math.max(...croma.clases));
}
