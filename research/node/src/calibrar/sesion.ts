import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Ejercicio } from "@skilltrack/contracts";
import {
  coberturaDelRango,
  modeloTeclado,
  nombreNota,
  notasEsperadas,
  rangoDe,
  type NotaEsperada,
  type SecuenciaEsperada,
} from "@skilltrack/core";
import { instrumentoDe, type Instrumento } from "../ingesta/validar.ts";

export interface ClipSesion {
  codigo: string;
  instrumento: Instrumento;
  fecha: string;
  hora: string | null;
  archivo: string;
  sha256: string;
}

export interface TomaSesion {
  codigo: string;
  instrumento: Instrumento | null;
  hora: string | null;
  ejercicio: string;
  manos: "MI" | "MD" | "juntas";
}

export interface Sesion {
  clips: ClipSesion[];
  tomas: TomaSesion[];
}

// Tonalidad de cada ejercicio del repertorio publicado.
const TONALIDADES: Record<string, string> = {
  "EJ-01": "Do mayor",
  "EJ-02": "Fa mayor",
  "EJ-03": "Si♭ mayor",
  "EJ-04": "Mi♭ mayor",
};

function manosDelCodigo(codigo: string): TomaSesion["manos"] {
  const m = /-(MI|MD)-/i.exec(codigo);
  return m ? (m[1]!.toUpperCase() as "MI" | "MD") : "juntas";
}

async function leerJson<T>(ruta: string): Promise<T> {
  return JSON.parse(await readFile(ruta, "utf8")) as T;
}

/** Lee lo que dejó la ingesta en la carpeta de la sesión. */
export async function leerSesion(carpeta: string): Promise<Sesion> {
  const dirCalibracion = join(carpeta, "calibracion");
  const fichas = existsSync(dirCalibracion)
    ? (await readdir(dirCalibracion)).filter((n) => n.endsWith(".json")).sort()
    : [];
  const clips = await Promise.all(
    fichas.map(async (nombre) => {
      const f = await leerJson<ClipSesion>(join(dirCalibracion, nombre));
      return {
        codigo: f.codigo,
        instrumento: f.instrumento,
        fecha: f.fecha,
        hora: f.hora || null,
        archivo: f.archivo,
        sha256: f.sha256,
      };
    }),
  );

  const tomas: TomaSesion[] = [];
  for (const nombre of (await readdir(carpeta)).sort()) {
    const ruta = join(carpeta, nombre, "meta.json");
    if (!nombre.startsWith("PAQ-") || !existsSync(ruta)) continue;
    const meta = await leerJson<{
      codigo_toma: string;
      campos: Record<string, string>;
      versiones: { ejercicio: string };
    }>(ruta);
    tomas.push({
      codigo: meta.codigo_toma,
      instrumento: instrumentoDe(meta.campos.instrumento ?? ""),
      hora: meta.campos.hora || null,
      ejercicio: meta.versiones.ejercicio.split("@")[0]!,
      manos: manosDelCodigo(meta.codigo_toma),
    });
  }
  return { clips, tomas };
}

function minutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h! * 60 + m!;
}

export interface AsociacionTomas {
  porClip: Record<string, string[]>;
  sinCalibracion: { codigo: string; motivo: string }[];
}

/**
 * Cada toma usa el clip de su instrumento. Si el teléfono se movió y se recalibró, hay varios:
 * vale el último anterior a la toma. Ante la duda la toma queda sin calibración y se informa.
 */
export function asociarTomas(clips: ClipSesion[], tomas: TomaSesion[]): AsociacionTomas {
  const porClip = Object.fromEntries(clips.map((c) => [c.codigo, [] as string[]]));
  const sinCalibracion: AsociacionTomas["sinCalibracion"] = [];
  for (const toma of tomas) {
    const candidatos = clips.filter((c) => c.instrumento === toma.instrumento);
    let elegido: ClipSesion | undefined;
    let motivo = "No hay un clip CAL- de su instrumento";
    if (candidatos.length === 1) {
      elegido = candidatos[0];
    } else if (candidatos.length > 1) {
      motivo = "Hay varios clips de su instrumento y ninguno es anterior a su hora";
      if (toma.hora) {
        const hora = minutos(toma.hora);
        elegido = candidatos
          .filter((c) => c.hora !== null && minutos(c.hora) <= hora)
          .sort((a, b) => minutos(b.hora!) - minutos(a.hora!))[0];
      }
    }
    if (elegido) porClip[elegido.codigo]!.push(toma.codigo);
    else sinCalibracion.push({ codigo: toma.codigo, motivo });
  }
  return { porClip, sinCalibracion };
}

/** Secuencia que se espera oír y ver en la toma; null si no se conoce su ejercicio. */
export interface EsperadasDeToma {
  esperadas: NotaEsperada[];
  secuencia: SecuenciaEsperada;
  /** Versión del ejercicio de la que salió la partitura; null con la escala provisional. */
  version: number | null;
}

/**
 * Notas que se esperan en la toma: las de la partitura importada en la versión vigente del
 * catálogo, si existe; si no, la escala provisional. null si no se conoce su ejercicio.
 */
export function esperadasDe(toma: TomaSesion, catalogo: Ejercicio[] = []): EsperadasDeToma | null {
  const ejercicio = catalogo.find((e) => e.codigo === toma.ejercicio);
  const tonalidad = ejercicio?.tonalidad ?? TONALIDADES[toma.ejercicio];
  if (!tonalidad) return null;
  const eventos = ejercicio?.version_vigente.eventos_esperados ?? [];
  const { esperadas, secuencia } = notasEsperadas(eventos, tonalidad, toma.manos);
  return {
    esperadas,
    secuencia,
    version: secuencia === "partitura" ? ejercicio!.version_vigente.version : null,
  };
}

export interface Rango {
  min: number;
  max: number;
}

/** Tramo de teclas que debe cubrir la calibración para servir a todas estas tomas. */
export function rangoDeTomas(tomas: TomaSesion[], catalogo: Ejercicio[] = []): Rango | null {
  const notas = tomas.flatMap((t) => esperadasDe(t, catalogo)?.esperadas ?? []);
  return notas.length ? rangoDe(notas) : null;
}

/** "Do4–Do6": las blancas que encierran el rango, que son las que se marcan al calibrar. */
export function nombreRango(r: Rango): string {
  const m = modeloTeclado(r.min, r.max);
  return `${nombreNota(m.primeraBlanca)}–${nombreNota(m.ultimaBlanca)}`;
}

export interface FaltaDeRango {
  calibrado: Rango;
  necesario: Rango;
  faltan: ("graves" | "agudas")[];
  /** Qué teclas marcar al recalibrar, en palabras. */
  marcar: string;
}

/**
 * ¿El tramo calibrado cubre las notas que se esperan? Si no, dice qué teclas marcar: desde la
 * blanca más grave que hace falta hasta la más aguda, uniendo lo calibrado con lo necesario.
 */
export function faltaDeRango(calibrado: Rango, necesario: Rango): FaltaDeRango | null {
  const { cubre, faltan } = coberturaDelRango(
    modeloTeclado(calibrado.min, calibrado.max),
    necesario.min,
    necesario.max,
  );
  if (cubre) return null;
  const union = modeloTeclado(
    Math.min(calibrado.min, necesario.min),
    Math.max(calibrado.max, necesario.max),
  );
  return {
    calibrado,
    necesario,
    faltan,
    marcar:
      `La calibración cubre ${nombreRango(calibrado)} y hacen falta ${nombreRango(necesario)}: ` +
      `recalibra con la nota grave en ${nombreNota(union.primeraBlanca)} (MIDI ${union.primeraBlanca}) ` +
      `y la aguda en ${nombreNota(union.ultimaBlanca)} (MIDI ${union.ultimaBlanca}), y toca los bordes ` +
      `de esas dos teclas.`,
  };
}

export function nombreSesion(clip: ClipSesion): string {
  return `${clip.fecha}-${clip.codigo.replace(/^CAL-/i, "")}`;
}
