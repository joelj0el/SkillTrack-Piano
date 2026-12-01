import { alinearNotas, type AlineamientoNotas } from "../alineacion/notas.ts";
import { fusionar, type AtaqueFusionado } from "../alineacion/fusion.ts";
import {
  alinearPorMano,
  golpesPorMano,
  periodoDelPulso,
  type AlineamientoPorMano,
  type Modalidad,
} from "../alineacion/manos.ts";
import { bandaEnAtaque } from "../audio/registro.ts";
import { desfaseEntreManos } from "../medidas/desfase.ts";
import { registrarEventos, type EventoRegistrado } from "./registro.ts";
import { PARAMETROS_ATAQUES, detectarAtaques, separacionPorTempo } from "../audio/ataques.ts";
import { cromaEnAtaque } from "../audio/croma.ts";
import { claseConUmbral, medirRuido, type FuenteRuido, type Ruido } from "../audio/ruido.ts";
import { analizarTempo, type AnalisisTempo } from "../audio/tempo.ts";
import type { NotaEsperada } from "../ejercicio/escala.ts";
import { resultadoVisual, type ResultadoNotaVisual } from "../ejercicio/resultado.ts";
import { aplicar, type Homografia } from "../geometria/homografia.ts";
import { modeloTeclado } from "../geometria/teclado.ts";
import {
  detectarDescensos,
  eventosVisuales,
  type EventoVisual,
  type MuestraAltura,
} from "../rasgos/dedos.ts";
import { SeguidorManos, type Asignacion, type IdMano } from "../rasgos/manos.ts";
import { DEDOS, PUNTA, type Dedo, type Punto3 } from "../rasgos/rasgos.ts";

/** Muestra de una mano en un fotograma: altura de cada punta y su posición en la imagen (px). */
export interface MuestraMano {
  t: number;
  alturas: Partial<Record<Dedo, number>>;
  puntas: Partial<Record<Dedo, { x: number; y: number }>>;
}

export interface AudioGrabado {
  muestras: Float32Array;
  tasa: number;
  /** Instante de la primera muestra en el mismo reloj que las series visuales (s). */
  t0: number;
}

/** Sonido sin notas para medir el ruido de fondo (PRM-26): el teclado vacío o el silencio previo. */
export interface RuidoGrabado {
  muestras: Float32Array;
  tasa: number;
}

export interface PedidoAnalisis {
  series: Partial<Record<"MI" | "MD", MuestraMano[]>>;
  audio?: AudioGrabado;
  /** Ruido de referencia; sin él se mide en lo grabado antes del primer ataque. */
  ruido?: RuidoGrabado;
  metronomo?: "con" | "sin";
  tempoElegido?: number;
  calibracion: Homografia;
  rango: { min: number; max: number };
  esperadas: NotaEsperada[];
}

/** Ataque oído: instante en el reloj de las series, croma y clase dominante (null si es dudosa). */
export interface AtaqueOido {
  t: number;
  clase: number | null;
  energia: number;
  croma: number[];
}

export interface ResultadoAcustico {
  ataques: number[];
  oidas: AtaqueOido[];
  /** Una entrada por instante esperado (a manos juntas, ambas manos en octava). */
  notas: AlineamientoNotas;
  tempo: AnalisisTempo | null;
  fusion: AtaqueFusionado[];
  /** De dónde salió el umbral de ruido (PRM-26); null si no hubo tramo suficiente (PRM-27). */
  ruido: {
    fuente: FuenteRuido;
    umbral_energia: number;
    umbral_flujo: number;
    duracion_s: number;
  } | null;
  /** Separación mínima entre ataques usada (s), según el tempo (PRM-28). */
  separacion_s: number;
}

/** Cómo se resolvió cada nota esperada: por el audio, por la visión, por ambos o por ninguno. */
export interface ResolucionNota {
  idx: number;
  mano: IdMano;
  modalidad: Modalidad | null;
}

export interface RespuestaAnalisis {
  notas: ResultadoNotaVisual[];
  visuales: EventoVisual[];
  acustico: ResultadoAcustico | null;
  /** Una entrada por nota esperada (PRM-16 v2). */
  resolucion: ResolucionNota[];
  /** Alineamiento por mano (E9); null si no hubo golpes para estimar el pulso. */
  porMano: AlineamientoPorMano | null;
  /** Un registro por evento esperado, con la modalidad de cada dato (ResultadoIntento v2). */
  eventos: EventoRegistrado[];
  duracionAnalisisMs: number;
}

/**
 * Identidad de cada mano en la imagen, con el seguidor del núcleo. Con la vista de referencia
 * (cámara detrás del pianista) la izquierda de la imagen es la mano izquierda; con la cámara
 * frontal la imagen está en espejo y se invierte x antes de asignar.
 */
export function crearAsignador<M extends readonly Punto3[]>(frontal: () => boolean) {
  const seguidor = new SeguidorManos<M>(0.5);
  return (manos: readonly M[]): Asignacion<M> =>
    seguidor.asignar(
      manos.map((m) => {
        const muneca = m[0]!;
        return { muneca: { x: frontal() ? 1 - muneca.x : muneca.x, y: muneca.y }, datos: m };
      }),
    );
}

/** Muestra de cada mano del fotograma: altura de cada punta (profundidad relativa) y posición. */
export function muestrasDelFotograma(
  asignacion: Partial<Record<IdMano, { datos: readonly Punto3[] }>>,
  ancho: number,
  alto: number,
  t: number,
): Partial<Record<IdMano, MuestraMano>> {
  const salida: Partial<Record<IdMano, MuestraMano>> = {};
  for (const id of ["MI", "MD"] as const) {
    const m = asignacion[id]?.datos;
    if (!m) continue;
    const palma = Math.hypot(m[5]!.x - m[17]!.x, ((m[5]!.y - m[17]!.y) * alto) / ancho) || 1;
    const alturas: MuestraMano["alturas"] = {};
    const puntas: MuestraMano["puntas"] = {};
    for (const dedo of DEDOS) {
      const p = m[PUNTA[dedo]]!;
      // Profundidad relativa a la muñeca: el dedo que baja se aleja de la cámara (versión simple;
      // la estimación de la altura con la vista de referencia la decide S1).
      alturas[dedo] = -p.z / palma;
      puntas[dedo] = { x: p.x * ancho, y: p.y * alto };
    }
    salida[id] = { t, alturas, puntas };
  }
  return salida;
}

export type Series = Partial<Record<IdMano, MuestraMano[]>>;

/**
 * Búfer incremental (la extracción ocurre mientras se toca; el análisis, al terminar): agrega la
 * muestra de cada mano a su serie con su marca de tiempo. Una muestra que no avanza en el tiempo
 * (repetida o fuera de orden) se descarta, así cada serie queda en orden estricto. Devuelve
 * cuántas agregó.
 */
export function agregarAlBufer(
  series: Series,
  muestras: Partial<Record<IdMano, MuestraMano>>,
): number {
  let agregadas = 0;
  for (const id of ["MI", "MD"] as const) {
    const m = muestras[id];
    if (!m) continue;
    const serie = (series[id] ??= []);
    const ultima = serie.at(-1);
    if (ultima && m.t <= ultima.t) continue;
    serie.push(m);
    agregadas++;
  }
  return agregadas;
}

/**
 * PRM-16 v2: una nota esperada es evaluable si el audio la resuelve (se oyó con clase: correcta o
 * incorrecta) o si la visión la resuelve (se vio el dedo bajar sobre su tecla). Antes, con audio
 * se ignoraba la visión.
 */
export function resolverNotas(
  esperadas: readonly NotaEsperada[],
  notasVisuales: readonly ResultadoNotaVisual[],
  acustico: ResultadoAcustico | null,
): ResolucionNota[] {
  // El audio tiene un estado por instante de la mano de referencia (la de `analizarAudio`).
  const manoAudio = esperadas.some((n) => n.mano === "MD") ? "MD" : "MI";
  const oidaEn = new Map<number, { clase: number; resuelta: boolean }>();
  if (acustico) {
    esperadas
      .filter((n) => n.mano === manoAudio)
      .forEach((n, i) => {
        const estado = acustico.notas.esperadas[i]?.estado;
        oidaEn.set(n.tiempoBeats, {
          clase: n.claseAltura,
          resuelta: estado === "correcta" || estado === "incorrecta",
        });
      });
  }
  const vista = new Map(notasVisuales.map((v) => [v.idx, v.resultado.estado === "detectada"]));
  return esperadas.map((n) => {
    const oida = oidaEn.get(n.tiempoBeats);
    // La otra mano comparte el ataque oído solo si toca la misma clase (octava paralela).
    const porAudio = !!oida?.resuelta && (n.mano === manoAudio || oida.clase === n.claseAltura);
    const porVision = vista.get(n.idx) === true;
    const modalidad: Modalidad | null =
      porAudio && porVision ? "VA" : porAudio ? "A" : porVision ? "V" : null;
    return { idx: n.idx, mano: n.mano, modalidad };
  });
}

/** Fracción de notas esperadas que el audio o la visión resolvieron (PRM-16 v2). */
export function fraccionEvaluable(r: RespuestaAnalisis): number {
  return r.resolucion.filter((n) => n.modalidad !== null).length / Math.max(1, r.resolucion.length);
}

/** Análisis con el núcleo (en la app se ejecuta dentro del Web Worker). */
export function analizar(p: PedidoAnalisis, reloj: () => number): RespuestaAnalisis {
  const inicio = reloj();
  const modelo = modeloTeclado(p.rango.min, p.rango.max);
  const visuales: EventoVisual[] = [];
  for (const mano of ["MI", "MD"] as const) {
    const serie = p.series[mano];
    if (!serie?.length) continue;
    const muestras: MuestraAltura[] = serie.map((m) => ({ t: m.t, alturas: m.alturas }));
    const punta = (dedo: Dedo, t: number) => {
      const cercana = serie.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
      const p2 = cercana.puntas[dedo];
      return p2 ? aplicar(p.calibracion, p2) : null;
    };
    visuales.push(...eventosVisuales(mano, detectarDescensos(muestras, DEDOS), punta, modelo));
  }
  const reducido = p.audio ? reducirTasa(p.audio.muestras, p.audio.tasa) : null;
  const acustico = p.audio && reducido ? analizarAudio(p, p.audio, reducido, visuales) : null;
  const { porMano, eventos } = alinearYRegistrar(p, visuales, acustico, reducido);
  const notas = resultadoVisual(p.esperadas, visuales);
  return {
    notas,
    visuales,
    acustico,
    resolucion: resolverNotas(p.esperadas, notas, acustico),
    porMano,
    eventos,
    duracionAnalisisMs: reloj() - inicio,
  };
}

/** E9, E9b y E11 sobre los ataques oídos (o, sin audio, sobre los eventos visuales). */
function alinearYRegistrar(
  p: PedidoAnalisis,
  visuales: EventoVisual[],
  acustico: ResultadoAcustico | null,
  reducido: { muestras: Float32Array; tasa: number } | null,
): { porMano: AlineamientoPorMano | null; eventos: EventoRegistrado[] } {
  const manosPresentes = new Set(p.esperadas.map((n) => n.mano));
  const manos = manosPresentes.size === 2 ? "juntas" : manosPresentes.has("MI") ? "MI" : "MD";
  const oidas = acustico?.oidas ?? [];
  const golpes = golpesPorMano(oidas, visuales, manos);
  const periodo = periodoDelPulso(p.tempoElegido ?? null, p.esperadas, [
    ...golpes.MI,
    ...golpes.MD,
  ]);
  if (periodo === null) return { porMano: null, eventos: [] };
  const porMano = alinearPorMano(p.esperadas, golpes, periodo);
  const banda =
    p.audio && reducido
      ? (i: number, grave: number, agudo: number) =>
          bandaEnAtaque(reducido.muestras, reducido.tasa, oidas[i]!.t - p.audio!.t0, grave, agudo)
      : undefined;
  const desfases =
    manos === "juntas"
      ? desfaseEntreManos(p.esperadas, porMano, visuales, banda)
      : new Map<number, never>();
  const rasgosEn = (mano: "MI" | "MD", t: number) => {
    const serie = p.series[mano];
    if (!serie?.length) return {};
    const cercana = serie.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    return Object.fromEntries(
      Object.entries(cercana.alturas).map(([dedo, v]) => [`altura.${dedo}`, v as number]),
    );
  };
  const eventos = registrarEventos({
    esperadas: p.esperadas,
    alineado: porMano,
    desfases,
    visuales,
    rasgosEn,
  });
  return { porMano, eventos };
}

/** Promedio por bloques hasta ~22 kHz: los parámetros del núcleo de audio están a esa tasa. */
export function reducirTasa(
  muestras: Float32Array,
  tasa: number,
): { muestras: Float32Array; tasa: number } {
  const k = Math.max(1, Math.round(tasa / 22050));
  if (k === 1) return { muestras, tasa };
  const salida = new Float32Array(Math.floor(muestras.length / k));
  for (let i = 0; i < salida.length; i++) {
    let suma = 0;
    for (let j = 0; j < k; j++) suma += muestras[i * k + j]!;
    salida[i] = suma / k;
  }
  return { muestras: salida, tasa: tasa / k };
}

function analizarAudio(
  p: PedidoAnalisis,
  audio: AudioGrabado,
  { muestras, tasa }: { muestras: Float32Array; tasa: number },
  visuales: EventoVisual[],
): ResultadoAcustico {
  const separacion = separacionPorTempo(
    p.esperadas.map((n) => n.tiempoBeats),
    p.tempoElegido ?? null,
  );
  const base = { ...PARAMETROS_ATAQUES, separacionMinima: separacion };
  const ruido = ruidoDeReferencia(p.ruido, muestras, tasa, base);
  const relativos = detectarAtaques(
    muestras,
    tasa,
    ruido ? { ...base, flujoMinimo: ruido.flujo } : base,
  );
  const oidas = relativos.map((t) => {
    const croma = cromaEnAtaque(muestras, tasa, t);
    const clase = claseConUmbral(croma, ruido?.energia ?? null);
    return { t: t + audio.t0, clase, energia: croma.energia, croma: [...croma.clases] };
  });
  const ataques = oidas.map((o) => o.t);
  const mano = p.esperadas.some((n) => n.mano === "MD") ? "MD" : "MI";
  const esperadasPorInstante = p.esperadas.filter((n) => n.mano === mano).map((n) => n.claseAltura);
  // Con muy pocos ataques no se puede estimar el tempo: queda en null.
  let tempo: AnalisisTempo | null;
  try {
    tempo = analizarTempo(ataques, {
      metronomo: p.metronomo ?? "sin",
      tempoElegido: p.tempoElegido ?? null,
    });
  } catch {
    tempo = null;
  }
  return {
    ataques,
    oidas,
    notas: alinearNotas(esperadasPorInstante, oidas),
    tempo,
    fusion: fusionar(ataques, visuales),
    ruido: ruido
      ? {
          fuente: ruido.fuente,
          umbral_energia: ruido.energia,
          umbral_flujo: ruido.flujo,
          duracion_s: ruido.duracion_s,
        }
      : null,
    separacion_s: separacion,
  };
}

/** Margen antes del primer ataque que no se cuenta como ruido (el ataque se refina hacia atrás). */
const MARGEN_PREVIO_S = 0.05;

/**
 * Ruido de referencia (PRM-27): el que se entregó (clip de calibración con el teclado vacío o el
 * silencio previo al conteo), si es de la misma tasa; si no, lo grabado antes del primer ataque.
 */
function ruidoDeReferencia(
  entregado: RuidoGrabado | undefined,
  muestras: Float32Array,
  tasa: number,
  parametros: typeof PARAMETROS_ATAQUES,
): Ruido | null {
  if (entregado) {
    const r = reducirTasa(entregado.muestras, entregado.tasa);
    const medido = r.tasa === tasa ? medirRuido(r.muestras, tasa, "calibracion") : null;
    if (medido) return medido;
  }
  const primero = detectarAtaques(muestras, tasa, parametros)[0] ?? muestras.length / tasa;
  const fin = Math.max(0, Math.floor((primero - MARGEN_PREVIO_S) * tasa));
  return medirRuido(muestras.subarray(0, fin), tasa, "previo");
}
