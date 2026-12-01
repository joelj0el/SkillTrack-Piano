import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CalibracionSesion, type EntradaCalibracion, type Ejercicio } from "@skilltrack/contracts";
import {
  VERSION_NUCLEO,
  aplicar,
  calibracion,
  invertir,
  modeloTeclado,
  nombreNota,
  rangoEnCuadro,
  type Homografia,
  type ToquesCalibracion,
} from "@skilltrack/core";
import {
  asociarTomas,
  faltaDeRango,
  leerSesion,
  nombreRango,
  nombreSesion,
  rangoDeTomas,
  type TomaSesion,
} from "./sesion.ts";

export class ErrorCalibracion extends Error {}

export interface PedidoVista {
  rango: { min: number; max: number };
  ancho: number;
  alto: number;
  toques?: ToquesCalibracion | undefined;
}

export interface Vista {
  grave: string;
  aguda: string;
  homografia?: readonly number[];
  teclas?: { midi: number; negra: boolean; puntos: { x: number; y: number }[] }[];
  cubre?: boolean;
  faltan?: string[];
}

function modeloDe(rango: PedidoVista["rango"]) {
  if (rango.min > rango.max) throw new ErrorCalibracion("La nota grave supera a la aguda");
  return modeloTeclado(rango.min, rango.max);
}

function homografiaDe(toques: ToquesCalibracion, modelo: ReturnType<typeof modeloTeclado>) {
  try {
    return calibracion(toques, modelo);
  } catch {
    throw new ErrorCalibracion("Los 4 puntos no forman un cuadrilátero válido. Repítelos.");
  }
}

/** Misma geometría que la calibración de la app, sobre el fotograma del teclado vacío. */
export function previsualizar({ rango, ancho, alto, toques }: PedidoVista): Vista {
  const modelo = modeloDe(rango);
  const extremos = {
    grave: nombreNota(modelo.primeraBlanca),
    aguda: nombreNota(modelo.ultimaBlanca),
  };
  if (!toques) return extremos;
  const aPlano = homografiaDe(toques, modelo);
  const aImagen: Homografia = invertir(aPlano);
  const cobertura = rangoEnCuadro(aImagen, modelo, ancho, alto);
  return {
    ...extremos,
    homografia: aPlano,
    cubre: cobertura.cubre,
    faltan: cobertura.faltan,
    teclas: modelo.teclas.map((tecla) => {
      const [y0, y1] = tecla.negra ? [1, 3] : [0, 3];
      return {
        midi: tecla.midi,
        negra: tecla.negra,
        puntos: [
          { x: tecla.x0, y: y0! },
          { x: tecla.x1, y: y0! },
          { x: tecla.x1, y: y1! },
          { x: tecla.x0, y: y1! },
        ].map((p) => aplicar(aImagen, p)),
      };
    }),
  };
}

/** Rango que necesita cada ejercicio y mano de estas tomas: "EJ-02 MD: Fa4–Fa6". */
export function rangosPorEjercicio(tomas: TomaSesion[], catalogo: Ejercicio[] = []): string[] {
  const grupos = new Map<string, TomaSesion[]>();
  for (const t of tomas) {
    const clave = `${t.ejercicio} ${t.manos === "juntas" ? "a manos juntas" : t.manos}`;
    grupos.set(clave, [...(grupos.get(clave) ?? []), t]);
  }
  return [...grupos.entries()].sort().flatMap(([clave, grupo]) => {
    const r = rangoDeTomas(grupo, catalogo);
    return r ? [`${clave}: ${nombreRango(r)}`] : [];
  });
}

/** La calibración no alcanza: qué teclas marcar y para qué ejercicios. */
function mensajeDeRango(
  rango: { min: number; max: number },
  tomas: TomaSesion[],
  catalogo: Ejercicio[],
): string | null {
  const necesario = rangoDeTomas(tomas, catalogo);
  const falta = necesario ? faltaDeRango(rango, necesario) : null;
  if (!falta) return null;
  return `${falta.marcar} Lo piden: ${rangosPorEjercicio(tomas, catalogo).join("; ")}.`;
}

/**
 * Revisa las calibraciones ya guardadas contra las tomas que las usan (con el catálogo, si se da):
 * una por cada calibración que no cubre lo que se espera tocar.
 */
export async function revisarCalibraciones(
  carpeta: string,
  catalogo: Ejercicio[] = [],
): Promise<string[]> {
  const { tomas } = await leerSesion(carpeta);
  const avisos: string[] = [];
  const nombres = (await readdir(carpeta)).filter((n) => /^calibracion-.+.json$/.test(n)).sort();
  for (const nombre of nombres) {
    const documento = await leerCalibracion(join(carpeta, nombre));
    const suyas = tomas.filter((t) => documento.tomas.includes(t.codigo));
    const mensaje = mensajeDeRango(documento.rango, suyas, catalogo);
    if (mensaje) avisos.push(`${nombre}: ${mensaje}`);
  }
  return avisos;
}

export async function guardarCalibracion(
  carpeta: string,
  entrada: EntradaCalibracion,
  ahora: () => Date,
  catalogo: Ejercicio[] = [],
): Promise<{ ruta: string; tomas: string[] }> {
  const { clips, tomas } = await leerSesion(carpeta);
  const clip = clips.find((c) => c.codigo === entrada.clip);
  if (!clip) throw new ErrorCalibracion(`No existe el clip ${entrada.clip} en esta sesión`);

  const vista = previsualizar(entrada);
  if (!vista.cubre) {
    throw new ErrorCalibracion(
      `El encuadre no cubre las teclas del rango: faltan las ${vista.faltan?.join(" y ")}.`,
    );
  }
  const asociadas = asociarTomas(clips, tomas).porClip[clip.codigo] ?? [];
  modeloDe(entrada.rango);
  const mensaje = mensajeDeRango(
    entrada.rango,
    tomas.filter((t) => asociadas.includes(t.codigo)),
    catalogo,
  );
  if (mensaje)
    throw new ErrorCalibracion(`El rango no alcanza para las tomas de este clip. ${mensaje}`);

  const sesion = nombreSesion(clip);
  const documento = CalibracionSesion.parse({
    version: 1,
    sesion,
    clip: clip.codigo,
    instrumento: clip.instrumento,
    video: {
      archivo: clip.archivo,
      sha256: clip.sha256,
      ancho: entrada.ancho,
      alto: entrada.alto,
    },
    tiempo_fotograma_s: entrada.tiempo_fotograma_s,
    rango: entrada.rango,
    toques: entrada.toques,
    homografia: [...vista.homografia!],
    version_nucleo: VERSION_NUCLEO,
    guardada_en: ahora().toISOString(),
    tomas: asociadas,
  });
  const ruta = join(carpeta, `calibracion-${sesion}.json`);
  await writeFile(ruta, `${JSON.stringify(documento, null, 2)}\n`);
  return { ruta, tomas: asociadas };
}

export async function leerCalibracion(ruta: string): Promise<CalibracionSesion> {
  return CalibracionSesion.parse(JSON.parse(await readFile(ruta, "utf8")));
}
