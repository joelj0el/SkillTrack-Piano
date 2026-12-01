import { stft } from "./fft.ts";

export interface ParametrosAtaques {
  tamano: number;
  salto: number;
  /** Cuadros a cada lado para la mediana del umbral adaptativo. */
  ventanaMediana: number;
  /** Margen sobre la mediana, como fracción del flujo máximo. */
  delta: number;
  /** Separación mínima entre ataques (s). */
  separacionMinima: number;
  /** Flujo mínimo de un ataque: el umbral del ruido de fondo (PRM-26); 0 si no se midió. */
  flujoMinimo?: number;
}

/** PROPUESTA provisional: se ajusta con los clips del autor (S2). */
export const PARAMETROS_ATAQUES: ParametrosAtaques = {
  tamano: 1024,
  salto: 128,
  ventanaMediana: 8,
  delta: 0.08,
  separacionMinima: 0.06,
};

/** Flujo espectral con rectificación de media onda (solo aumentos de energía). */
export function flujoEspectral(cuadros: readonly Float64Array[]): Float64Array {
  const flujo = new Float64Array(cuadros.length);
  for (let k = 1; k < cuadros.length; k++) {
    const actual = cuadros[k]!;
    const anterior = cuadros[k - 1]!;
    let suma = 0;
    for (let b = 0; b < actual.length; b++) {
      const d = Math.log1p(actual[b]!) - Math.log1p(anterior[b]!);
      if (d > 0) suma += d;
    }
    flujo[k] = suma;
  }
  return flujo;
}

function mediana(valores: number[]): number {
  const ordenados = [...valores].sort((a, b) => a - b);
  return ordenados[Math.floor(ordenados.length / 2)] ?? 0;
}

// Bloque de ~5,8 ms a 22 050 Hz: más largo que el periodo de las notas graves del repertorio.
const BLOQUE = 128;
const PASO = 8;

/**
 * El pico del flujo dice en qué cuadro entra la nota, no cuándo: dentro del cuadro se busca el
 * bloque corto donde más sube la energía. Devuelve la muestra del ataque.
 */
function refinar(senal: ArrayLike<number>, inicioCuadro: number, tamano: number): number {
  const desde = Math.max(BLOQUE, inicioCuadro);
  const hasta = Math.min(senal.length - BLOQUE, inicioCuadro + tamano);
  const energia = (i: number) => {
    let e = 0;
    for (let j = i; j < i + BLOQUE; j++) e += senal[j]! * senal[j]!;
    return e;
  };
  let mejor = desde;
  let mayorSubida = Number.NEGATIVE_INFINITY;
  for (let i = desde; i < hasta; i += PASO) {
    const subida = energia(i) - energia(i - BLOQUE);
    if (subida > mayorSubida) {
      mayorSubida = subida;
      mejor = i;
    }
  }
  return mejor;
}

/**
 * Instantes de ataque (s): picos del flujo espectral sobre el umbral adaptativo y sobre el ruido,
 * refinados en el dominio del tiempo. Entre picos más cercanos que la separación mínima se queda
 * el más fuerte: la resonancia de la cuerda (batidos, el apagador) da picos menores después de la
 * nota, no antes.
 */
export function detectarAtaques(
  senal: ArrayLike<number>,
  tasa: number,
  p: ParametrosAtaques = PARAMETROS_ATAQUES,
): number[] {
  const { cuadros } = stft(senal, tasa, p.tamano, p.salto);
  const flujo = flujoEspectral(cuadros);
  const maximo = Math.max(...flujo, 1e-12);
  const candidatos: { k: number; v: number }[] = [];
  for (let k = 1; k < flujo.length - 1; k++) {
    const v = flujo[k]!;
    if (v < flujo[k - 1]! || v < flujo[k + 1]!) continue;
    if (v <= (p.flujoMinimo ?? 0)) continue;
    const vecinos = Array.from(
      flujo.subarray(Math.max(0, k - p.ventanaMediana), k + p.ventanaMediana + 1),
    );
    if (v < mediana(vecinos) + p.delta * maximo) continue;
    candidatos.push({ k, v });
  }
  const aceptados: number[] = [];
  for (const { k } of candidatos.sort((x, y) => y.v - x.v)) {
    const t = refinar(senal, k * p.salto, p.tamano) / tasa;
    if (aceptados.some((a) => Math.abs(a - t) < p.separacionMinima)) continue;
    aceptados.push(t);
  }
  return aceptados.sort((x, y) => x - y);
}

/**
 * PRM-28 v1: separación mínima entre ataques como fracción del intervalo esperado más corto. Con
 * PRM-10 cada ataque puede desviarse ±25 % de su intervalo: dos notas seguidas quedan, en el peor
 * caso permitido, a 0,5 intervalos. 0,4 queda por debajo con margen y no suprime ninguna.
 */
export const FRACCION_INTERVALO = 0.4;

/**
 * Separación mínima para la ejecución: la mayor entre la fija (60 ms) y PRM-28 sobre el intervalo
 * esperado más corto entre instantes distintos a este tempo. Sin tempo, la fija.
 */
export function separacionPorTempo(
  tiemposBeats: readonly number[],
  tempo: number | null,
  base = PARAMETROS_ATAQUES.separacionMinima,
): number {
  if (!tempo || tempo <= 0) return base;
  const instantes = [...new Set(tiemposBeats)].sort((a, b) => a - b);
  let menor = Number.POSITIVE_INFINITY;
  for (let i = 1; i < instantes.length; i++)
    menor = Math.min(menor, instantes[i]! - instantes[i - 1]!);
  if (!Number.isFinite(menor)) return base;
  return Math.max(base, FRACCION_INTERVALO * menor * (60 / tempo));
}

/** Empareja detectados y anotados con tolerancia (s); F1 = 2PR/(P+R). */
export function f1Ataques(
  detectados: readonly number[],
  anotados: readonly number[],
  tolerancia = 0.05,
) {
  const usados = new Set<number>();
  let aciertos = 0;
  for (const a of anotados) {
    const i = detectados.findIndex((d, j) => !usados.has(j) && Math.abs(d - a) <= tolerancia);
    if (i >= 0) {
      usados.add(i);
      aciertos++;
    }
  }
  const precision = detectados.length ? aciertos / detectados.length : 0;
  const exhaustividad = anotados.length ? aciertos / anotados.length : 0;
  const f1 =
    precision + exhaustividad ? (2 * precision * exhaustividad) / (precision + exhaustividad) : 0;
  return { precision, exhaustividad, f1 };
}
