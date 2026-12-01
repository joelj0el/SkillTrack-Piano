import { describe, expect, it } from "vitest";
import { crearMedidorDePico, crearMemoriaReciente } from "./microfono.ts";

const TASA = 48000;
const bloque = (amplitud: number) =>
  Float32Array.from({ length: 128 }, (_, i) => amplitud * Math.sin(i / 3));

describe("medidor de nivel", () => {
  it("PU-audio-21: tras un pitido, el medidor mantiene el pico durante un segundo de silencio", () => {
    const medir = crearMedidorDePico(TASA);
    let nivel: number | null = null;
    // 0,1 s de pitido y luego 0,8 s de silencio digital.
    for (let i = 0; i < 38; i++) nivel = medir(bloque(0.5)) ?? nivel;
    const pico = nivel!;
    for (let i = 0; i < 300; i++) nivel = medir(bloque(0)) ?? nivel;
    expect(pico).toBeGreaterThan(-20);
    expect(nivel).toBe(pico);
  });

  it("PU-audio-22: pasado más de un segundo de silencio, el medidor baja", () => {
    const medir = crearMedidorDePico(TASA);
    let nivel: number | null = null;
    for (let i = 0; i < 38; i++) nivel = medir(bloque(0.5)) ?? nivel;
    for (let i = 0; i < 600; i++) nivel = medir(bloque(0)) ?? nivel;
    expect(nivel).toBe(-100);
  });
});

describe("memoria de lo último oído (ruido de fondo, PRM-26)", () => {
  it("PU-web-57: guarda solo lo último, en orden, aunque lleguen muchos bloques", () => {
    const memoria = crearMemoriaReciente(300);
    expect(memoria.leer()).toHaveLength(0);
    for (let i = 0; i < 10; i++) memoria.agregar(new Float32Array(128).fill(i));
    const leido = memoria.leer();
    expect(leido).toHaveLength(300);
    expect(leido.at(-1)).toBe(9);
    expect(leido[0]).toBe(7);
    // Es una copia: modificarla no cambia lo guardado.
    leido.fill(-1);
    expect(memoria.leer().at(-1)).toBe(9);
  });
});
