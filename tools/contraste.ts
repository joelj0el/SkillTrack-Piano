// Verifica el contraste WCAG 2.2 AA de cada par de colores de los tokens, en claro y en oscuro.
// Uso: pnpm design:contraste
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface Par {
  texto: string;
  fondo: string;
  minimo: number;
}

export type Temas = Record<"claro" | "oscuro", Record<string, string>>;

export interface Fallo {
  tema: keyof Temas;
  texto: string;
  fondo: string;
  razon: number;
  minimo: number;
}

const TEXTO = 4.5;
const COMPONENTE = 3;

const textoSobre = (texto: string, fondos: string[]): Par[] =>
  fondos.map((fondo) => ({ texto, fondo, minimo: TEXTO }));
const componenteSobre = (texto: string, fondos: string[]): Par[] =>
  fondos.map((fondo) => ({ texto, fondo, minimo: COMPONENTE }));

const SUPERFICIES = [
  "--color-fondo",
  "--color-fondo-medio",
  "--color-fondo-2",
  "--color-superficie",
  "--color-superficie-2",
];
const FAMILIAS = ["correcto", "nota", "tiempo", "mano", "no-evaluable"];
/** Superficies translúcidas (vidrio): se mezclan con cada fondo sólido y cuenta el peor caso. */
const VIDRIOS = ["--vidrio-fondo", "--vidrio-fondo-fuerte"];
const FONDOS_DEL_VIDRIO = ["--color-fondo", "--color-fondo-medio", "--color-fondo-2"];

export const PARES: Par[] = [
  ...textoSobre("--color-texto", SUPERFICIES),
  ...textoSobre("--color-texto-suave", SUPERFICIES),
  ...textoSobre("--color-enlace", SUPERFICIES),
  ...textoSobre("--color-peligro", SUPERFICIES),
  // Tarjetas de vidrio (planes, inicio, resultados): texto, precio y botones secundario y de texto.
  ...textoSobre("--color-texto", VIDRIOS),
  ...textoSobre("--color-texto-suave", VIDRIOS),
  ...textoSobre("--color-enlace", VIDRIOS),
  ...textoSobre("--color-correcto", VIDRIOS),
  ...componenteSobre("--color-borde-control", VIDRIOS),
  ...componenteSobre("--color-borde-boton", [...SUPERFICIES, ...VIDRIOS]),
  ...componenteSobre("--color-foco", VIDRIOS),
  ...textoSobre("--color-sobre-acento", ["--color-acento", "--color-acento-pulsado"]),
  ...textoSobre("--color-sobre-boton", ["--color-boton", "--color-boton-pulsado"]),
  ...textoSobre("--color-lateral-texto", ["--color-lateral"]),
  ...textoSobre("--color-lateral-suave", ["--color-lateral"]),
  ...textoSobre("--color-sobre-lateral-activo", ["--color-lateral-activo"]),
  ...textoSobre("--color-portada-texto", ["--color-portada", "--color-portada-2"]),
  ...textoSobre("--color-portada-suave", ["--color-portada", "--color-portada-2"]),
  ...textoSobre("--color-sobre-portada-boton", ["--color-portada-boton"]),
  ...textoSobre("--color-sobre-peligro", ["--color-peligro"]),
  ...textoSobre("--color-aviso-texto", ["--color-aviso-fondo"]),
  ...textoSobre("--color-texto-sobre-video", ["--color-velo-video"]),
  ...FAMILIAS.flatMap((f) => [
    ...textoSobre(`--color-${f}`, [`--color-${f}-fondo`]),
    ...textoSobre(`--color-${f}`, ["--color-superficie"]),
  ]),
  ...componenteSobre("--color-borde-control", SUPERFICIES),
  ...componenteSobre("--color-acento", SUPERFICIES),
  ...componenteSobre("--color-foco", SUPERFICIES),
  ...componenteSobre("--color-tecla-negra", ["--color-tecla-blanca"]),
  ...componenteSobre("--color-tecla-activa", ["--color-tecla-negra", "--color-superficie"]),
];

function canal(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminancia(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}

/** Color que se ve: un rgb(r g b / a) translúcido mezclado sobre un fondo sólido (#rrggbb). */
export function mezclar(color: string, fondo: string): string {
  const m = /^rgb\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\/\s*([\d.]+)\s*\)$/.exec(color);
  if (!m) return color;
  const alfa = Number(m[4]);
  const n = Number.parseInt(fondo.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (
    "#" +
    [1, 2, 3]
      .map((i) => Math.round(Number(m[i]) * alfa + base[i - 1]! * (1 - alfa)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function razon(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

function bloque(css: string, selector: string): Record<string, string> {
  const inicio = css.indexOf(`${selector} {`);
  if (inicio < 0) throw new Error(`No existe el bloque ${selector}`);
  const cuerpo = css.slice(inicio, css.indexOf("}", inicio));
  return Object.fromEntries(
    [
      ...cuerpo.matchAll(
        /(--(?:color|vidrio)-[a-z0-9-]+):\s*(#[0-9a-f]{6}|rgb\([\d.\s/]+\))\s*;/gi,
      ),
    ].map((m) => [m[1]!, m[2]!]),
  );
}

/** El tema oscuro hereda del claro lo que no redefine. */
export function leerTemas(css: string): Temas {
  const claro = bloque(css, ":root");
  return { claro, oscuro: { ...claro, ...bloque(css, ':root[data-tema="oscuro"]') } };
}

export function verificar(temas: Temas): Fallo[] {
  const fallos: Fallo[] = [];
  for (const tema of ["claro", "oscuro"] as const) {
    for (const { texto, fondo, minimo } of PARES) {
      const [a, b] = [temas[tema][texto], temas[tema][fondo]];
      // Sobre vidrio, la razón es la peor entre las mezclas con cada fondo sólido.
      const fondos = b?.startsWith("rgb")
        ? FONDOS_DEL_VIDRIO.map((f) => temas[tema][f]).map((f) => (f ? mezclar(b, f) : undefined))
        : [b];
      const valor = a && fondos.every(Boolean) ? Math.min(...fondos.map((f) => razon(a, f!))) : 0;
      if (valor < minimo) fallos.push({ tema, texto, fondo, razon: valor, minimo });
    }
  }
  return fallos;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const ruta = resolve(import.meta.dirname, "../apps/web/src/design/tokens.css");
  const fallos = verificar(leerTemas(readFileSync(ruta, "utf8")));
  for (const f of fallos) {
    console.error(
      `${f.tema}: ${f.texto} sobre ${f.fondo} = ${f.razon.toFixed(2)} (mínimo ${f.minimo})`,
    );
  }
  console.log(
    fallos.length
      ? `${fallos.length} pares no cumplen.`
      : `Los ${PARES.length} pares cumplen en claro y en oscuro.`,
  );
  process.exitCode = fallos.length ? 1 : 0;
}
