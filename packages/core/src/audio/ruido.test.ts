import { describe, expect, it } from "vitest";
import { detectarAtaques } from "./ataques.ts";
import { cromaEnAtaque } from "./croma.ts";
import { K_RUIDO, claseConUmbral, medirRuido, umbralRobusto } from "./ruido.ts";
import { ruidoColoreado, secuencia, sumarRuido } from "./sintesis.ts";

const TASA = 22050;
const ESCALA = [60, 62, 64, 65, 67, 69, 71, 72];

/**
 * Banco de ruido sintético fijado antes de elegir k: blanco y coloreado, tres niveles, cinco
 * semillas. Para cada caso: energías de un tramo de referencia (de él sale el umbral) y de otro
 * tramo independiente del mismo ruido (sobre él se cuentan los falsos positivos).
 */
const RUIDOS = {
  blanco: (n: number, s: number, se: number) => sumarRuido(new Float32Array(n), s, se),
  coloreado: ruidoColoreado,
};
const BANCO = Object.values(RUIDOS).flatMap((generar) =>
  [1e-4, 1e-3, 1e-2].flatMap((sigma) =>
    [1, 2, 3, 4, 5].map((semilla) => {
      const referencia = medirRuido(generar(2 * TASA, sigma, 100 + semilla), TASA, "calibracion")!;
      const tramo = generar(3 * TASA, sigma, semilla);
      const energias: number[] = [];
      for (let t = 0.2; t < 2.6; t += 0.01) energias.push(cromaEnAtaque(tramo, TASA, t).energia);
      return { referencia: referencia.energias, energias };
    }),
  ),
);

/** Peor fracción, entre todos los casos del banco, de ruido que supera el umbral con este k. */
function peorFalsosPositivos(k: number): number {
  return Math.max(
    ...BANCO.map(({ referencia, energias }) => {
      const umbral = umbralRobusto(referencia, k);
      return energias.filter((e) => e > umbral).length / energias.length;
    }),
  );
}

/** Criterio fijado antes de mirar datos: a lo sumo el 1 % del ruido pasa por nota. */
const FALSOS_POSITIVOS_MAX = 0.01;
const REJILLA_K = [2, 2.5, 3, 4, 5, 6, 8];

describe("umbral de energía relativo al ruido (PRM-26)", () => {
  it("PU-audio-25: el umbral es la mediana más k desviaciones robustas (1,4826 · MAD)", () => {
    // Mediana 3, MAD 1 → 3 + k · 1,4826.
    expect(umbralRobusto([1, 2, 3, 4, 5], 3)).toBeCloseTo(3 + 3 * 1.4826, 6);
    expect(umbralRobusto([0, 0, 0, 0])).toBe(0);
  });

  it("PU-audio-26: k es el menor de la rejilla con el que a lo sumo 1 % del ruido pasa como nota", () => {
    const cumple = REJILLA_K.filter((k) => peorFalsosPositivos(k) <= FALSOS_POSITIVOS_MAX);
    expect(cumple[0]).toBe(K_RUIDO);
  });

  it("PU-audio-27: con el k elegido el ruido sintético nunca supera el 1 %; con uno menor, sí", () => {
    expect(peorFalsosPositivos(K_RUIDO)).toBeLessThanOrEqual(FALSOS_POSITIVOS_MAX);
    const anterior = REJILLA_K[REJILLA_K.indexOf(K_RUIDO) - 1]!;
    expect(peorFalsosPositivos(anterior)).toBeGreaterThan(FALSOS_POSITIVOS_MAX);
  });

  it("PU-audio-28: una escala suave con ruido se oye entera; con el umbral fijo anterior, no", () => {
    // Notas a 0,03 de amplitud (unos −30 dBFS, como un teléfono a un metro) y ruido de 0,002.
    const sigma = 0.002;
    const tiempos = ESCALA.map((_, i) => 1 + i * 0.25);
    const senal = sumarRuido(
      secuencia(
        ESCALA.map((midi, i) => ({ midi, t: tiempos[i]!, amplitud: 0.03 })),
        3.4,
        TASA,
      ),
      sigma,
      11,
    );
    const ruido = medirRuido(senal.subarray(0, Math.round(0.9 * TASA)), TASA, "previo")!;
    ESCALA.forEach((midi, i) => {
      const croma = cromaEnAtaque(senal, TASA, tiempos[i]!);
      expect(claseConUmbral(croma, ruido.energia), `midi ${midi}`).toBe(midi % 12);
      // El umbral fijo de antes (1e-3) la dejaba dudosa.
      expect(croma.energia).toBeLessThan(1e-3);
    });
  });

  it("PU-audio-29: en un tramo de solo ruido ningún ataque recibe clase", () => {
    const senal = sumarRuido(new Float32Array(4 * TASA), 0.002, 21);
    const ruido = medirRuido(senal.subarray(0, TASA), TASA, "previo")!;
    const clases = detectarAtaques(senal, TASA).map((t) =>
      claseConUmbral(cromaEnAtaque(senal, TASA, t), ruido.energia),
    );
    expect(clases.filter((c) => c !== null)).toEqual([]);
  });

  it("PU-audio-30: con menos de medio segundo de ruido no hay umbral (y la nota queda dudosa)", () => {
    const corto = sumarRuido(new Float32Array(Math.round(0.4 * TASA)), 0.002, 3);
    expect(medirRuido(corto, TASA, "previo")).toBeNull();
    const croma = cromaEnAtaque(secuencia([{ midi: 60, t: 0.3 }], 1, TASA), TASA, 0.3);
    expect(claseConUmbral(croma, null)).toBeNull();
  });

  it("PU-audio-31: en silencio digital el umbral es 0 y una nota cualquiera lo supera; el silencio, no", () => {
    const ruido = medirRuido(new Float32Array(TASA), TASA, "calibracion")!;
    expect(ruido.energia).toBe(0);
    const senal = secuencia([{ midi: 64, t: 0.3, amplitud: 0.0005 }], 1, TASA);
    expect(claseConUmbral(cromaEnAtaque(senal, TASA, 0.3), ruido.energia)).toBe(4);
    expect(claseConUmbral(cromaEnAtaque(new Float32Array(TASA), TASA, 0.3), 0)).toBeNull();
  });
});
