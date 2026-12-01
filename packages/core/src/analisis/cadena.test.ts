import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { secuencia, sumarRuido } from "../audio/sintesis.ts";
import { secuenciaEscala } from "../ejercicio/escala.ts";
import type { ResultadoNotaVisual } from "../ejercicio/resultado.ts";
import { homografia } from "../geometria/homografia.ts";
import {
  agregarAlBufer,
  analizar,
  crearAsignador,
  fraccionEvaluable,
  muestrasDelFotograma,
  resolverNotas,
  type MuestraMano,
  type ResultadoAcustico,
  type RespuestaAnalisis,
  type Series,
} from "./cadena.ts";

const manoEn = (x: number, z = 0) => Array.from({ length: 21 }, () => ({ x, y: 0.5, z }));

const visual = (idx: number, vista: boolean): ResultadoNotaVisual => ({
  idx,
  mano: "MD",
  midiEsperado: 60,
  resultado: vista
    ? { estado: "detectada", dedo: "indice", t: 0 }
    : { estado: "no-evaluable", motivo: "sin evento visual" },
});

const conAudio = (
  estados: ("correcta" | "incorrecta" | "dudosa" | "faltante")[],
): ResultadoAcustico => ({
  ataques: [],
  oidas: [],
  tempo: null,
  fusion: [],
  ruido: null,
  separacion_s: 0.06,
  notas: {
    extras: [],
    esperadas: estados.map((estado, t) =>
      estado === "faltante"
        ? { estado }
        : estado === "incorrecta"
          ? { estado, t, claseOida: 1 }
          : { estado, t },
    ),
  },
});

const respuesta = (resolucion: RespuestaAnalisis["resolucion"]): RespuestaAnalisis => ({
  notas: [],
  visuales: [],
  acustico: null,
  resolucion,
  porMano: null,
  eventos: [],
  duracionAnalisisMs: 0,
});

describe("cadena compartida por la app y el reprocesamiento", () => {
  it("PU-cadena-01: la mano de la izquierda de la imagen es la izquierda, salvo en espejo", () => {
    const directa = crearAsignador(() => false)([manoEn(0.8), manoEn(0.2)]);
    expect(directa.MI?.datos[0]?.x).toBe(0.2);
    const espejo = crearAsignador(() => true)([manoEn(0.8), manoEn(0.2)]);
    expect(espejo.MI?.datos[0]?.x).toBe(0.8);
  });

  it("PU-cadena-02: cada mano da la altura relativa de cada punta y su posición en píxeles", () => {
    const m = manoEn(0.5).map((p, i) => ({ ...p, x: i === 5 ? 0.4 : i === 17 ? 0.6 : p.x }));
    m[8] = { x: 0.25, y: 0.5, z: -0.1 };
    const s = muestrasDelFotograma({ MD: { datos: m } }, 1000, 500, 2);
    expect(s.MI).toBeUndefined();
    expect(s.MD?.t).toBe(2);
    expect(s.MD?.puntas.indice).toEqual({ x: 250, y: 250 });
    expect(s.MD?.alturas.indice).toBeCloseTo(0.5, 6);
  });

  it("PU-cadena-03: cuenta cada nota que el audio o la visión resolvieron, con su modalidad", () => {
    const esperadas = secuenciaEscala("Do mayor", "MD").slice(0, 4);
    const notas = esperadas.map((n, i) => visual(n.idx, [true, false, true, false][i]!));
    const acustico = conAudio(["correcta", "incorrecta", "dudosa", "faltante"]);
    const resolucion = resolverNotas(esperadas, notas, acustico);
    expect(resolucion.map((r) => r.modalidad)).toEqual(["VA", "A", "V", null]);
    expect(fraccionEvaluable(respuesta(resolucion))).toBe(0.75);
    expect(fraccionEvaluable(respuesta([]))).toBe(0);
  });

  it("PU-cadena-06: con el audio todo dudoso, las notas vistas siguen contando (antes daban 0 %)", () => {
    const esperadas = secuenciaEscala("Do mayor", "MI");
    const notas = esperadas.map((n) => visual(n.idx, true));
    const acustico = conAudio(esperadas.map(() => "dudosa"));
    const resolucion = resolverNotas(esperadas, notas, acustico);
    expect(resolucion.every((r) => r.modalidad === "V")).toBe(true);
    expect(fraccionEvaluable(respuesta(resolucion))).toBe(1);
    // Sin cámara ni audio resuelto, ninguna nota cuenta.
    const nada = resolverNotas(
      esperadas,
      esperadas.map((n) => visual(n.idx, false)),
      acustico,
    );
    expect(fraccionEvaluable(respuesta(nada))).toBe(0);
  });

  it("PU-cadena-07: a manos juntas en octava el ataque oído resuelve las dos manos; con otra clase, solo la suya", () => {
    const juntas = secuenciaEscala("Do mayor", "juntas");
    const sinVer = juntas.map((n) => visual(n.idx, false));
    const instantes = juntas.filter((n) => n.mano === "MD").length;
    const r = resolverNotas(juntas, sinVer, conAudio(new Array(instantes).fill("correcta")));
    expect(r.every((x) => x.modalidad === "A")).toBe(true);
    // Si la izquierda tuviera otra clase en ese instante, el sonido no la resuelve.
    const otraClase = juntas.map((n) =>
      n.mano === "MI" ? { ...n, claseAltura: (n.claseAltura + 1) % 12 } : n,
    );
    const r2 = resolverNotas(otraClase, sinVer, conAudio(new Array(instantes).fill("correcta")));
    expect(r2.filter((x) => x.mano === "MI").every((x) => x.modalidad === null)).toBe(true);
    expect(r2.filter((x) => x.mano === "MD").every((x) => x.modalidad === "A")).toBe(true);
  });

  it("PU-cadena-04: cada ataque oído conserva su croma y su clase", () => {
    const esperadas = secuenciaEscala("Do mayor", "MD").slice(0, 4);
    const tasa = 22050;
    const muestras = secuencia(
      esperadas.map((n, i) => ({ midi: n.midi, t: 0.2 + i * 0.5 })),
      2.5,
      tasa,
    );
    const identidad = homografia(
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
      [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ],
    );
    const { acustico } = analizar(
      {
        series: {},
        calibracion: identidad,
        rango: { min: 60, max: 72 },
        esperadas,
        audio: { muestras, tasa, t0: 1 },
        // Teclado vacío antes de empezar: de él sale el umbral de ruido (PRM-26).
        ruido: { muestras: new Float32Array(tasa), tasa },
      },
      () => 0,
    );
    expect(acustico?.oidas.length).toBe(acustico?.ataques.length);
    const primera = acustico!.oidas[0]!;
    expect(primera.t).toBe(acustico!.ataques[0]);
    expect(primera.croma).toHaveLength(12);
    expect(primera.clase).toBe(0);
  });
});

describe("ruido de referencia en el análisis (PRM-26 a PRM-28)", () => {
  const tasa = 22050;
  const esperadas = secuenciaEscala("Do mayor", "MD").slice(0, 4);
  const identidad = homografia(
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ],
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ],
  );
  const tocar = (inicio: number) =>
    sumarRuido(
      secuencia(
        esperadas.map((n, i) => ({ midi: n.midi, t: inicio + i * 0.25, amplitud: 0.05 })),
        inicio + 2,
        tasa,
      ),
      0.001,
      3,
    );
  const analizarCon = (muestras: Float32Array, ruido?: Float32Array) =>
    analizar(
      {
        series: {},
        calibracion: identidad,
        rango: { min: 60, max: 84 },
        esperadas,
        tempoElegido: 60,
        audio: { muestras, tasa, t0: 0 },
        ...(ruido ? { ruido: { muestras: ruido, tasa } } : {}),
      },
      () => 0,
    ).acustico!;

  it("PU-cadena-08: usa el ruido entregado (teclado vacío) y, si no hay, el silencio previo", () => {
    const conClip = analizarCon(tocar(0.2), sumarRuido(new Float32Array(tasa), 0.001, 9));
    expect(conClip.ruido?.fuente).toBe("calibracion");
    expect(conClip.notas.esperadas.map((n) => n.estado)).toEqual(new Array(4).fill("correcta"));

    const conSilencio = analizarCon(tocar(1.2));
    expect(conSilencio.ruido?.fuente).toBe("previo");
    expect(conSilencio.notas.esperadas.map((n) => n.estado)).toEqual(new Array(4).fill("correcta"));
    // Semicorcheas a ♩ = 60: 0,25 s entre notas; PRM-28 da 0,4 × 0,25 s.
    expect(conSilencio.separacion_s).toBeCloseTo(0.1, 9);
  });

  it("PU-cadena-09: sin ruido de referencia las notas oídas quedan dudosas, nunca incorrectas", () => {
    const sinRuido = analizarCon(tocar(0.2));
    expect(sinRuido.ruido).toBeNull();
    expect(sinRuido.oidas.every((o) => o.clase === null)).toBe(true);
    expect(sinRuido.notas.esperadas.some((n) => n.estado === "incorrecta")).toBe(false);
  });
});

describe("análisis al terminar la ejecución", () => {
  it("PU-capture-12: un índice que baja sobre Re4 produce esa nota con el dedo detectado", () => {
    const esperadas = secuenciaEscala("Do mayor", "MD").slice(0, 2); // Do4, Re4
    // Plano del teclado = imagen (calibración identidad sobre el tramo Do4–Do6).
    const identidad = homografia(
      [
        { x: 0, y: 0 },
        { x: 15, y: 0 },
        { x: 0, y: 1 },
        { x: 15, y: 1 },
      ],
      [
        { x: 0, y: 0 },
        { x: 15, y: 0 },
        { x: 0, y: 1 },
        { x: 15, y: 1 },
      ],
    );
    const serie: MuestraMano[] = [1, 0.9, 0.8, 0.9, 1].map((altura, i) => ({
      t: i / 10,
      alturas: { indice: altura },
      puntas: { indice: { x: 1.5, y: 0.5 } }, // segunda blanca del tramo: Re4
    }));

    const r = analizar(
      { series: { MD: serie }, calibracion: identidad, rango: { min: 60, max: 84 }, esperadas },
      () => 0,
    );

    expect(r.notas[1]!.resultado).toEqual({ estado: "detectada", dedo: "indice", t: 0.2 });
    expect(r.notas[0]!.resultado.estado).toBe("no-evaluable");
  });
});

describe("análisis con audio", () => {
  it("PU-capture-13: una escala sintética a 44,1 kHz se oye correcta, con tempo estable", () => {
    const esperadas = secuenciaEscala("Do mayor", "MD").slice(0, 8);
    const tasa = 44100;
    const senal = secuencia(
      esperadas.map((n, i) => ({ midi: n.midi, t: 0.3 + i * 0.25 })),
      2.6,
      tasa,
    );
    const r = analizar(
      {
        series: {},
        audio: { muestras: senal, tasa, t0: 4 },
        ruido: { muestras: new Float32Array(tasa), tasa },
        metronomo: "sin",
        tempoElegido: 60,
        calibracion: homografia(
          [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 },
          ],
          [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 },
          ],
        ),
        rango: { min: 60, max: 84 },
        esperadas,
      },
      () => 0,
    );
    const acustico = r.acustico!;
    expect(acustico.notas.esperadas.map((n) => n.estado)).toEqual(new Array(8).fill("correcta"));
    expect(acustico.ataques[0]).toBeCloseTo(4.3, 1);
    expect(acustico.tempo?.estado).toBe("estable");
    expect(acustico.tempo?.tempoInicial).toBeCloseTo(60, 0);
    // Sin eventos visuales, cada ataque queda solo con audio.
    expect(acustico.fusion.every((f) => f.modalidad === "A")).toBe(true);
    // Registro v2: uno por nota esperada; sin cámara, la nota es solo audio y no hay dedo.
    expect(r.eventos).toHaveLength(8);
    expect(r.eventos.every((e) => e.nota.estado === "correcta" && e.nota.modalidad === "A")).toBe(
      true,
    );
    expect(r.eventos.every((e) => e.dedo.estado === "no-detectado")).toBe(true);
  });
});

describe("búfer incremental de series (TI-HU05-04)", () => {
  const muestra = (t: number, altura = 0): MuestraMano => ({
    t,
    alturas: { indice: altura },
    puntas: { indice: { x: 1, y: 2 } },
  });

  it("PU-cadena-05: agrega cada muestra a la serie de su mano con su marca de tiempo y descarta la que no avanza", () => {
    const series: Series = {};
    expect(agregarAlBufer(series, { MI: muestra(0.1), MD: muestra(0.1) })).toBe(2);
    expect(agregarAlBufer(series, { MD: muestra(0.2, 0.5) })).toBe(1);
    // Repetida o fuera de orden: no entra, para que el tiempo de la serie solo avance.
    expect(agregarAlBufer(series, { MD: muestra(0.2), MI: muestra(0.05) })).toBe(0);
    expect(series.MI!.map((m) => m.t)).toEqual([0.1]);
    expect(series.MD!.map((m) => [m.t, m.alturas.indice])).toEqual([
      [0.1, 0],
      [0.2, 0.5],
    ]);
  });

  it("PP-cadena-01: para cualquier orden de llegada, cada serie queda en orden estricto y sin perder un instante nuevo", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(fc.constantFrom("MI" as const, "MD" as const), fc.integer({ min: 0, max: 50 })),
        ),
        (llegadas) => {
          const series: Series = {};
          const maximo: Record<string, number> = {};
          for (const [mano, t] of llegadas) {
            const nueva = t > (maximo[mano] ?? -Infinity);
            expect(agregarAlBufer(series, { [mano]: muestra(t) })).toBe(nueva ? 1 : 0);
            if (nueva) maximo[mano] = t;
          }
          for (const s of Object.values(series)) {
            for (let i = 1; i < s.length; i++) expect(s[i]!.t).toBeGreaterThan(s[i - 1]!.t);
          }
        },
      ),
    );
  });
});
