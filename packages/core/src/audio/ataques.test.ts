import { describe, expect, it } from "vitest";
import { PARAMETROS_ATAQUES, detectarAtaques, f1Ataques, separacionPorTempo } from "./ataques.ts";
import { medirRuido } from "./ruido.ts";
import { midiAHz, notaResonante, ruidoColoreado, secuencia, sumarRuido } from "./sintesis.ts";

const TASA = 22050;
// Escala de Do mayor ascendente a ♩ = 60 en semicorcheas: una nota cada 250 ms.
const ESCALA = [60, 62, 64, 65, 67, 69, 71, 72];
const TIEMPOS = ESCALA.map((_, i) => 0.3 + i * 0.25);

describe("detección de ataques", () => {
  it("PU-audio-05: en una señal limpia cada ataque se recupera con error ≤ 10 ms", () => {
    const senal = secuencia(
      ESCALA.map((midi, i) => ({ midi, t: TIEMPOS[i]! })),
      2.6,
      TASA,
    );
    const detectados = detectarAtaques(senal, TASA);

    expect(detectados).toHaveLength(TIEMPOS.length);
    detectados.forEach((t, i) => expect(Math.abs(t - TIEMPOS[i]!)).toBeLessThanOrEqual(0.01));
  });

  it("PU-audio-06: a ♩ = 75 (200 ms entre notas) tampoco se pierden ni duplican ataques", () => {
    const tiempos = ESCALA.map((_, i) => 0.3 + i * 0.2);
    const senal = secuencia(
      ESCALA.map((midi, i) => ({ midi, t: tiempos[i]! })),
      2.2,
      TASA,
    );

    expect(f1Ataques(detectarAtaques(senal, TASA), tiempos, 0.05).f1).toBe(1);
  });

  it("PU-audio-07: el silencio no produce ataques", () => {
    expect(detectarAtaques(new Float32Array(TASA), TASA)).toEqual([]);
  });

  it("PU-audio-08: F1 con tolerancia: dentro de ±50 ms acierta, fuera no", () => {
    expect(f1Ataques([1.0, 2.05], [1.0, 2.0], 0.05).f1).toBe(1);
    expect(f1Ataques([1.0, 2.051], [1.0, 2.0], 0.05).f1).toBeCloseTo(0.5);
    expect(f1Ataques([], [1.0], 0.05).f1).toBe(0);
  });
});

describe("ataques en el registro grave", () => {
  it("PU-audio-09: la escala de Do3 a Do4 también se recupera con error ≤ 10 ms", () => {
    const graves = [48, 50, 52, 53, 55, 57, 59, 60];
    const tiempos = graves.map((_, i) => 0.3 + i * 0.25);
    const senal = secuencia(
      graves.map((midi, i) => ({ midi, t: tiempos[i]! })),
      2.6,
      TASA,
    );
    const detectados = detectarAtaques(senal, TASA);

    expect(detectados).toHaveLength(tiempos.length);
    detectados.forEach((t, i) => expect(Math.abs(t - tiempos[i]!)).toBeLessThanOrEqual(0.01));
  });
});

describe("exceso de ataques con resonancia y ruido (PRM-26, PRM-28)", () => {
  const PASOS = [2, 2, 1, 2, 2, 2, 1];
  const subida = [60];
  for (let i = 0; i < 14; i++) subida.push(subida.at(-1)! + PASOS[i % 7]!);
  // Escala de 2 octavas, subida y bajada: 29 notas en semicorcheas a ♩ = 60.
  const ESCALA_29 = [...subida, ...subida.slice(0, -1).reverse()];
  const SEPARACION = separacionPorTempo(
    ESCALA_29.map((_, i) => i / 4),
    60,
  );

  /** Toma con varios segundos de solo ruido antes y después, como un video real. */
  function toma(amplitud: number, ruido: (n: number) => Float32Array, margen = 5) {
    const tiempos = ESCALA_29.map((_, i) => margen + i * 0.25);
    const senal = ruido(Math.ceil((2 * margen + 29 * 0.25) * TASA));
    ESCALA_29.forEach((midi, i) =>
      notaResonante(senal, midiAHz(midi), tiempos[i]!, TASA, amplitud, 6),
    );
    const previo = medirRuido(
      senal.subarray(0, Math.round((margen - 0.1) * TASA)),
      TASA,
      "previo",
    )!;
    const antes = detectarAtaques(senal, TASA);
    const ahora = detectarAtaques(senal, TASA, {
      ...PARAMETROS_ATAQUES,
      separacionMinima: SEPARACION,
      flujoMinimo: previo.flujo,
    });
    return { tiempos, antes, ahora };
  }

  /** Precisión: fracción de ataques detectados que son notas (±50 ms). */
  const precision = (detectados: number[], tiempos: number[]) =>
    detectados.filter((d) => tiempos.some((t) => Math.abs(t - d) <= 0.05)).length /
    Math.max(1, detectados.length);

  it("PU-audio-32: la separación mínima es 0,4 del intervalo esperado más corto, nunca menos de 60 ms", () => {
    expect(SEPARACION).toBeCloseTo(0.1, 9);
    expect(separacionPorTempo([0, 0.25, 0.5], null)).toBe(0.06);
    // A ♩ = 240 en semicorcheas el 40 % daría 25 ms: queda la fija.
    expect(separacionPorTempo([0, 0.25, 0.5], 240)).toBe(0.06);
    // Las notas simultáneas (acordes, manos juntas) no cuentan como intervalo.
    expect(separacionPorTempo([0, 0, 0.5, 0.5, 1], 60)).toBeCloseTo(0.2, 9);
  });

  it("PU-audio-33: entre dos picos más cercanos que la separación se queda el más fuerte", () => {
    const senal = secuencia(
      [
        { midi: 64, t: 0.3, amplitud: 0.05 },
        { midi: 67, t: 0.37, amplitud: 0.5 },
      ],
      1.2,
      TASA,
    );
    const detectados = detectarAtaques(senal, TASA, {
      ...PARAMETROS_ATAQUES,
      separacionMinima: 0.1,
    });
    expect(detectados).toHaveLength(1);
    expect(Math.abs(detectados[0]! - 0.37)).toBeLessThanOrEqual(0.01);
  });

  it("PU-audio-34: una escala suave con resonancia y ruido blanco ya no da el doble de ataques", () => {
    const { tiempos, antes, ahora } = toma(0.01, (n) => sumarRuido(new Float32Array(n), 0.003, 5));
    expect(antes.length).toBeGreaterThan(2 * tiempos.length);
    expect(f1Ataques(ahora, tiempos, 0.05).f1).toBeGreaterThanOrEqual(0.95);
  }, 30_000);

  it("PU-audio-35: con ruido coloreado fuerte, lo que se detecta son notas (las débiles quedan sin ataque)", () => {
    const { tiempos, antes, ahora } = toma(0.02, (n) => ruidoColoreado(n, 0.009, 5));
    expect(antes.length).toBeGreaterThan(3 * tiempos.length);
    expect(ahora.length).toBeLessThanOrEqual(tiempos.length);
    expect(precision(ahora, tiempos)).toBeGreaterThanOrEqual(0.95);
  }, 30_000);

  it("PU-audio-36: con el piso de ruido, un tramo de solo ruido no produce ataques", () => {
    for (const ruido of [
      sumarRuido(new Float32Array(6 * TASA), 0.003, 31),
      ruidoColoreado(6 * TASA, 0.009, 32),
    ]) {
      const referencia = medirRuido(ruido.subarray(0, 2 * TASA), TASA, "calibracion")!;
      const resto = ruido.subarray(2 * TASA);
      expect(
        detectarAtaques(resto, TASA, { ...PARAMETROS_ATAQUES, flujoMinimo: referencia.flujo }),
      ).toEqual([]);
    }
  });
});
