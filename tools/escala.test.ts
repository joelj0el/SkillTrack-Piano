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
