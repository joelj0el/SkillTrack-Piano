/**
 * Disposición de una partitura sencilla en un sistema de piano (clave de sol para la mano
 * derecha y de fa para la izquierda) a partir de las notas del catálogo: posición de cada nota,
 * líneas adicionales, plicas, barras de semicorcheas, armadura, compases y digitación.
 * Solo calcula; el dibujo en SVG está en Pentagrama.tsx.
 */
import type { NotaEsperada } from "@skilltrack/core";

export const LETRAS = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"] as const;
const CLASE_LETRA = [0, 2, 4, 5, 7, 9, 11];
const PASOS_MAYOR = [2, 2, 1, 2, 2, 2, 1];
/** Alteraciones de la armadura: positivo sostenidos, negativo bemoles. */
const ARMADURAS: Record<string, number> = {
  Do: 0,
  Sol: 1,
  Re: 2,
  La: 3,
  Mi: 4,
  Si: 5,
  "Fa♯": 6,
  "Do♯": 7,
  Fa: -1,
  "Si♭": -2,
  "Mi♭": -3,
  "La♭": -4,
  "Re♭": -5,
  "Sol♭": -6,
};
// Orden de las alteraciones de la armadura como índice de letra (Fa Do Sol Re La Mi Si).
const ORDEN_SOSTENIDOS = [3, 0, 4, 1, 5, 2, 6];
const ORDEN_BEMOLES = [6, 2, 5, 1, 4, 0, 3];

export const ESPACIO = 8; // distancia entre líneas del pentagrama
const MEDIO = ESPACIO / 2;
const SEPARACION_NOTAS = 18;
const ALTO_PLICA = 3.5 * ESPACIO;
const MARGEN_SUPERIOR = 5 * ESPACIO;
const ENTRE_PENTAGRAMAS = 9 * ESPACIO;
const INICIO_CLAVE = 4;
const ANCHO_CLAVE = 30;
const ANCHO_ALTERACION = 9;
const ANCHO_COMPAS = 20;

/** Escalón diatónico de la línea inferior: Mi4 en clave de sol y Sol2 en clave de fa. */
const LINEA_INFERIOR = { MD: 4 * 7 + 2, MI: 2 * 7 + 4 } as const;

export interface Tonalidad {
  /** Índice de letra de la tónica (0 = Do). */
  letra: number;
  clase: number;
  armadura: number;
}

export function tonalidadDe(texto: string): Tonalidad {
  const nombre = texto.replace(/\s*mayor\s*$/i, "").trim();
  const armadura = ARMADURAS[nombre];
  const letra = LETRAS.findIndex((l) => nombre.replace(/[♯♭]$/, "") === l);
  if (armadura === undefined || letra < 0) throw new Error(`Tonalidad no reconocida: ${texto}`);
  const alteracion = nombre.endsWith("♯") ? 1 : nombre.endsWith("♭") ? -1 : 0;
  return { letra, clase: (CLASE_LETRA[letra]! + alteracion + 12) % 12, armadura };
}

/** Alteración de cada letra según la armadura (−1, 0 o +1). */
function alteracionesDeArmadura(armadura: number): number[] {
  const alt = [0, 0, 0, 0, 0, 0, 0];
  const orden = armadura > 0 ? ORDEN_SOSTENIDOS : ORDEN_BEMOLES;
  for (let i = 0; i < Math.abs(armadura); i++) alt[orden[i]!] = Math.sign(armadura);
  return alt;
}

export interface NotaEscrita {
  letra: number;
  /** Alteración real de la nota (−1, 0, +1). */
  alteracion: number;
  /** Escalón diatónico absoluto: octava × 7 + letra. */
  escalon: number;
  /** Alteración que hay que escribir delante (null si la armadura ya la indica). */
  accidente: "♯" | "♭" | "♮" | null;
}

/** Cómo se escribe un MIDI en la tonalidad: las notas de la escala con la armadura. */
export function escribir(midi: number, t: Tonalidad): NotaEscrita {
  const clase = ((midi % 12) + 12) % 12;
  const deArmadura = alteracionesDeArmadura(t.armadura);
  let letra = -1;
  let tonica = t.clase;
  for (let i = 0; i < 7; i++) {
    if (tonica === clase) letra = (t.letra + i) % 7;
    tonica = (tonica + PASOS_MAYOR[i]!) % 12;
  }
  let alteracion: number;
  if (letra >= 0) {
    alteracion = clase - CLASE_LETRA[letra]!;
    if (alteracion > 6) alteracion -= 12;
    if (alteracion < -6) alteracion += 12;
  } else {
    // Fuera de la escala: bemol en tonalidades con bemoles, sostenido en las demás.
    const natural = CLASE_LETRA.indexOf(clase);
    if (natural >= 0) {
      letra = natural;
      alteracion = 0;
    } else if (t.armadura >= 0) {
      letra = CLASE_LETRA.indexOf(clase - 1);
      alteracion = 1;
    } else {
      letra = CLASE_LETRA.indexOf((clase + 1) % 12);
      alteracion = -1;
    }
  }
  const octava = Math.floor((midi - alteracion) / 12) - 1;
  const escribe = alteracion !== deArmadura[letra];
  const accidente = !escribe ? null : alteracion === 1 ? "♯" : alteracion === -1 ? "♭" : "♮";
  return { letra, alteracion, escalon: octava * 7 + letra, accidente };
}

export interface NotaDibujada {
  idx: number;
  mano: "MI" | "MD";
  x: number;
  y: number;
  accidente: NotaEscrita["accidente"];
  /** Alturas (y) de las líneas adicionales que necesita la nota. */
  adicionales: number[];
  plica: { x: number; y1: number; y2: number };
  dedo?: number;
  nombre: string;
}

export interface Barra {
  x1: number;
  x2: number;
  y: number;
  /** Hacia dónde se dibuja la segunda barra (las plicas hacia arriba la llevan debajo). */
  sentido: 1 | -1;
}

export interface Disposicion {
  ancho: number;
  alto: number;
  pentagramas: { mano: "MI" | "MD"; arriba: number }[];
  armadura: { mano: "MI" | "MD"; x: number; y: number; signo: "♯" | "♭" }[];
  compas: { x: number; numerador: string; denominador: string };
  notas: NotaDibujada[];
  barras: Barra[];
  lineasDivisorias: number[];
  digitacion: { x: number; y: number; dedo: number }[];
}

function arribaDe(mano: "MI" | "MD"): number {
  return mano === "MD" ? MARGEN_SUPERIOR : MARGEN_SUPERIOR + 4 * ESPACIO + ENTRE_PENTAGRAMAS;
}

function yDe(mano: "MI" | "MD", escalon: number): number {
  return arribaDe(mano) + 4 * ESPACIO - (escalon - LINEA_INFERIOR[mano]) * MEDIO;
}

const NOMBRE_ALTERACION = { 1: "♯", [-1]: "♭", 0: "" } as Record<number, string>;

export function disponer(
  notas: readonly NotaEsperada[],
  tonalidadTexto: string,
  compasTexto: string,
): Disposicion {
  const t = tonalidadDe(tonalidadTexto);
  const [numerador = "2", denominador = "4"] = compasTexto.split("/");
  const pulsosPorCompas = Number(numerador) * (4 / Number(denominador));
  const manos = (["MD", "MI"] as const).filter((m) => notas.some((n) => n.mano === m));
  const nAlteraciones = Math.abs(t.armadura);
  const inicioArmadura = INICIO_CLAVE + ANCHO_CLAVE;
  const xCompas = inicioArmadura + nAlteraciones * ANCHO_ALTERACION + 4;
  const inicioNotas = xCompas + ANCHO_COMPAS + SEPARACION_NOTAS / 2;
  const paso = 0.25; // semicorchea
  const xDe = (beats: number) => inicioNotas + (beats / paso) * SEPARACION_NOTAS;

  const armadura: Disposicion["armadura"] = [];
  const orden = t.armadura > 0 ? ORDEN_SOSTENIDOS : ORDEN_BEMOLES;
  for (const mano of manos) {
    for (let i = 0; i < nAlteraciones; i++) {
      const letra = orden[i]!;
      // Las alteraciones de la armadura se colocan en su octava habitual de cada clave.
      const base = mano === "MD" ? (t.armadura > 0 ? 5 : 4) : t.armadura > 0 ? 3 : 2;
      let escalon = base * 7 + letra;
      const tope = LINEA_INFERIOR[mano] + 8 + (t.armadura > 0 ? 1 : 0);
      if (escalon > tope) escalon -= 7;
      if (escalon < LINEA_INFERIOR[mano] + 1) escalon += 7;
      armadura.push({
        mano,
        x: inicioArmadura + i * ANCHO_ALTERACION,
        y: yDe(mano, escalon),
        signo: t.armadura > 0 ? "♯" : "♭",
      });
    }
  }

  const dibujadas: NotaDibujada[] = notas.map((n) => {
    const e = escribir(n.midi, t);
    const y = yDe(n.mano, e.escalon);
    const abajo = LINEA_INFERIOR[n.mano];
    const adicionales: number[] = [];
    for (let s = abajo - 2; s >= e.escalon; s -= 2) adicionales.push(yDe(n.mano, s));
    for (let s = abajo + 10; s <= e.escalon; s += 2) adicionales.push(yDe(n.mano, s));
    const octava = Math.floor((n.midi - e.alteracion) / 12) - 1;
    return {
      idx: n.idx,
      mano: n.mano,
      x: xDe(n.tiempoBeats),
      y,
      accidente: e.accidente,
      adicionales,
      plica: { x: 0, y1: y, y2: y },
      ...(n.dedo !== undefined ? { dedo: n.dedo } : {}),
      nombre: `${LETRAS[e.letra]}${NOMBRE_ALTERACION[e.alteracion]}${octava}`,
    };
  });

  // Grupos de un pulso por mano: plicas en la misma dirección y dos barras (semicorcheas).
  const barras: Barra[] = [];
  const digitacion: Disposicion["digitacion"] = [];
  const grupos = new Map<string, number[]>();
  notas.forEach((n, i) => {
    const clave = `${n.mano}:${Math.floor(n.tiempoBeats + 1e-9)}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), i]);
  });
  for (const indices of grupos.values()) {
    const grupo = indices.map((i) => dibujadas[i]!);
    const mano = grupo[0]!.mano;
    const centro = arribaDe(mano) + 2 * ESPACIO;
    const media = grupo.reduce((s, d) => s + d.y, 0) / grupo.length;
    const haciaArriba = media >= centro;
    const ys = grupo.map((d) => d.y);
    const extremo = haciaArriba ? Math.min(...ys) - ALTO_PLICA : Math.max(...ys) + ALTO_PLICA;
    for (const d of grupo) {
      const x = haciaArriba ? d.x + MEDIO + 1 : d.x - MEDIO - 1;
      d.plica = { x, y1: d.y, y2: extremo };
    }
    if (grupo.length > 1) {
      barras.push({
        x1: grupo[0]!.plica.x,
        x2: grupo.at(-1)!.plica.x,
        y: extremo,
        sentido: haciaArriba ? 1 : -1,
      });
    }
    for (const d of grupo) {
      if (d.dedo === undefined) continue;
      const borde =
        mano === "MD"
          ? Math.min(d.y, extremo, arribaDe(mano)) - ESPACIO
          : Math.max(d.y, extremo, arribaDe(mano) + 4 * ESPACIO) + 2 * ESPACIO;
      digitacion.push({ x: d.x, y: borde, dedo: d.dedo });
    }
  }

  const ultimo = Math.max(...notas.map((n) => n.tiempoBeats), 0);
  const lineasDivisorias: number[] = [];
  for (let b = pulsosPorCompas; b <= ultimo; b += pulsosPorCompas) {
    lineasDivisorias.push(xDe(b) - SEPARACION_NOTAS / 2);
  }
  const ancho = xDe(ultimo) + SEPARACION_NOTAS;
  lineasDivisorias.push(ancho - 1);
  const ysTodo = [
    ...dibujadas.flatMap((d) => [d.y, d.plica.y2]),
    ...digitacion.map((d) => d.y),
    arribaDe(manos.at(-1) ?? "MD") + 4 * ESPACIO,
  ];
  const alto = Math.max(...ysTodo) + 3 * ESPACIO;

  return {
    ancho,
    alto,
    pentagramas: manos.map((mano) => ({ mano, arriba: arribaDe(mano) })),
    armadura,
    compas: { x: xCompas, numerador, denominador },
    notas: dibujadas,
    barras,
    lineasDivisorias,
    digitacion,
  };
}
