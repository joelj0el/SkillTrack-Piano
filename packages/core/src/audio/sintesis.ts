/** Señales sintéticas deterministas para las pruebas del núcleo de audio (sin azar). */

/** Nota de piano simplificada: fundamental + 2 armónicos con caída exponencial. */
export function nota(
  muestras: Float32Array,
  frecuencia: number,
  inicio: number,
  tasa: number,
  amplitud = 0.5,
): void {
  const desde = Math.round(inicio * tasa);
  for (let i = desde; i < muestras.length; i++) {
    const t = (i - desde) / tasa;
    const envolvente = amplitud * Math.exp(-t * 6);
    if (envolvente < 1e-4) break;
    muestras[i]! +=
      envolvente *
      (Math.sin(2 * Math.PI * frecuencia * t) +
        0.5 * Math.sin(2 * Math.PI * 2 * frecuencia * t) +
        0.25 * Math.sin(2 * Math.PI * 3 * frecuencia * t));
  }
}

export function midiAHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Secuencia de notas en los instantes dados (s). */
export function secuencia(
  notas: readonly { midi: number; t: number; amplitud?: number }[],
  duracion: number,
  tasa: number,
): Float32Array {
  const muestras = new Float32Array(Math.ceil(duracion * tasa));
  for (const n of notas) nota(muestras, midiAHz(n.midi), n.t, tasa, n.amplitud);
  return muestras;
}

/** Generador congruencial con semilla: el mismo ruido en cada corrida de las pruebas. */
export function generador(semilla: number): () => number {
  let s = semilla >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Suma ruido blanco gaussiano de desviación `sigma` (Box–Muller con semilla). */
export function sumarRuido(muestras: Float32Array, sigma: number, semilla: number): Float32Array {
  const azar = generador(semilla);
  for (let i = 0; i < muestras.length; i++) {
    const u = Math.max(azar(), 1e-12);
    muestras[i]! += sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * azar());
  }
  return muestras;
}

/**
 * Nota con resonancia: dos cuerdas del mismo unísono ligeramente desafinadas (batido lento de la
 * envolvente, como en un piano real) y una caída más larga que la de `nota`.
 */
export function notaResonante(
  muestras: Float32Array,
  frecuencia: number,
  inicio: number,
  tasa: number,
  amplitud = 0.5,
  batidoHz = 7,
): void {
  const desde = Math.round(inicio * tasa);
  for (let i = desde; i < muestras.length; i++) {
    const t = (i - desde) / tasa;
    const envolvente = amplitud * Math.exp(-t * 2.5);
    if (envolvente < 1e-4) break;
    let v = 0;
    for (const [k, peso] of [
      [1, 1],
      [2, 0.6],
      [3, 0.35],
      [4, 0.2],
    ] as const) {
      const f = frecuencia * k;
      v +=
        (peso / 2) *
        (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * (f + batidoHz * k) * t));
    }
    muestras[i]! += envolvente * v;
  }
}

/** Ruido coloreado (más energía en graves, como el de una sala): blanco filtrado de un polo. */
export function ruidoColoreado(n: number, sigma: number, semilla: number): Float32Array {
  const blanco = sumarRuido(new Float32Array(n), sigma, semilla);
  const salida = new Float32Array(n);
  let y = 0;
  for (let i = 0; i < n; i++) {
    y = 0.95 * y + blanco[i]!;
    salida[i] = 0.3 * y;
  }
  return salida;
}
