import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const DISENO = resolve(import.meta.dirname, "../apps/web/src/design");
const TOKENS = readFileSync(resolve(DISENO, "tokens.css"), "utf8");
const BASE = readFileSync(resolve(DISENO, "base.css"), "utf8");

/** Valor en px de cada token de tamaño de texto, en un bloque del CSS (rem = 16 px). */
function tamanos(css: string): Record<string, number> {
  return Object.fromEntries(
    [...css.matchAll(/(--texto-[a-z-]+):\s*([\d.]+)rem\s*;/g)].map((m) => [
      m[1]!,
      Number(m[2]) * 16,
    ]),
  );
}

const PC = TOKENS.slice(TOKENS.indexOf("@media (min-width: 64rem)"));
const CELULAR = TOKENS.slice(0, TOKENS.indexOf("@media"));
// Excepción documentada en ADR-006: el número del conteo previo se lee a distancia, desde el piano.
const EXCEPCIONES = new Set(["--texto-conteo"]);

describe("escala tipográfica (diseño v3, ADR-006)", () => {
  it("PU-design-06: en el celular ningún texto supera 24 px, y en PC ninguno supera 28 px", () => {
    const celular = tamanos(CELULAR);
    const pc = { ...celular, ...tamanos(PC) };
    for (const [token, px] of Object.entries(celular)) {
      if (!EXCEPCIONES.has(token)) expect(px, token).toBeLessThanOrEqual(24);
    }
    for (const [token, px] of Object.entries(pc)) {
      if (!EXCEPCIONES.has(token)) expect(px, token).toBeLessThanOrEqual(28);
    }
    expect(celular).toMatchObject({
      "--texto-cuerpo": 15,
      "--texto-secundario": 13,
      "--texto-subtitulo": 17,
      "--texto-titulo": 20,
      "--texto-titulo-grande": 24,
      "--texto-saludo": 20,
      "--texto-boton": 15,
    });
    expect(tamanos(PC)).toMatchObject({
      "--texto-cuerpo": 16,
      "--texto-subtitulo": 20,
      "--texto-titulo": 24,
      "--texto-titulo-grande": 28,
    });
  });

  it("PU-design-07: una sola familia (Inter) y tamaños solo desde los tokens", () => {
    expect(TOKENS).not.toMatch(/--fuente-titulo|DM Serif/);
    expect(BASE).not.toMatch(/--fuente-titulo/);
    const usados = [...BASE.matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1]!.trim());
    const definidos = new Set(Object.keys(tamanos(TOKENS)));
    for (const valor of usados) {
      const token = /^var\((--texto-[a-z-]+)\)$/.exec(valor)?.[1];
      expect(token && definidos.has(token), valor).toBe(true);
    }
  });

  it("PU-design-08: interlineado 1,45 en el texto y 1,25 en los títulos", () => {
    expect(TOKENS).toMatch(/--interlineado:\s*1\.45;/);
    expect(TOKENS).toMatch(/--interlineado-titulo:\s*1\.25;/);
    expect(TOKENS).not.toMatch(/--interlineado-portada/);
  });

  it("PU-design-09: para el estudiante, el texto secundario no baja de 15 px (DS-01)", () => {
    const bloque = /\.aplicacion\[data-estudiante\]\s*\{([^}]*)\}/.exec(BASE)?.[1] ?? "";
    expect(bloque).toMatch(/--texto-secundario:\s*var\(--texto-sm\)/);
    expect(tamanos(TOKENS)["--texto-sm"]).toBe(15);
  });
});

/** Valor en px de un token de medida en un bloque del CSS. */
function medida(css: string, token: string): number | undefined {
  const m = new RegExp(`${token}:\\s*([\\d.]+)rem\\s*;`).exec(css);
  return m ? Number(m[1]) * 16 : undefined;
}

/** Cuerpo de la primera regla cuyo selector es exactamente `selector`. */
function regla(css: string, selector: string): string {
  const inicio = css.indexOf(`\n${selector} {`);
  return inicio < 0 ? "" : css.slice(inicio, css.indexOf("}", inicio));
}

describe("botones (diseño v3, ADR-006)", () => {
  it("PU-design-10: se ven de 44 px en el celular y de 40 px en PC; el área táctil sigue en 48 px (DS-05)", () => {
    expect(medida(CELULAR, "--alto-boton")).toBe(44);
    expect(medida(PC, "--alto-boton")).toBe(40);
    expect(medida(CELULAR, "--alto-toque")).toBe(48);
    // Un recuadro invisible agranda el área táctil hasta --alto-toque.
    const area = regla(BASE, 'button:not([aria-busy="true"])::before,\n.boton-enlace::before');
    expect(area).toContain("inset: calc((var(--alto-boton) - var(--alto-toque)) / 2);");
  });

  it("PU-design-11: texto de 15 px en peso 600 y relleno horizontal de 16 px", () => {
    const boton = regla(BASE, "button,\n.boton-enlace");
    expect(boton).toContain("min-height: var(--alto-boton);");
    expect(boton).toContain("font-size: var(--texto-boton);");
    expect(boton).toContain("font-weight: var(--peso-medio);");
    expect(boton).toContain("padding: var(--espacio-2) var(--espacio-4);");
  });
});
