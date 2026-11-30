import { secuenciaEscala } from "@skilltrack/core";
import { describe, expect, it } from "vitest";
import { disponer, escribir, tonalidadDe } from "./pentagrama.ts";

describe("partitura dibujada desde el catálogo", () => {
  it("PU-web-52: la escala se escribe con la armadura, líneas adicionales, barras y compases", () => {
    const fa = tonalidadDe("Fa mayor");
    expect(fa.armadura).toBe(-1);
    // Si♭ va en la armadura; Si natural lleva becuadro; Mi natural es de la escala.
    expect(escribir(70, fa)).toMatchObject({ letra: 6, alteracion: -1, accidente: null });
    expect(escribir(71, fa).accidente).toBe("♮");
    expect(escribir(64, fa).accidente).toBeNull();
    const doM = tonalidadDe("Do mayor");
    expect(escribir(66, doM)).toMatchObject({ letra: 3, accidente: "♯" });
    expect(escribir(63, tonalidadDe("Mi♭ mayor")).accidente).toBeNull();

    const notas = secuenciaEscala("Do mayor", "juntas");
    const d = disponer(notas, "Do mayor", "2/4");
    expect(d.pentagramas.map((p) => p.mano)).toEqual(["MD", "MI"]);
    expect(d.armadura).toEqual([]);
    expect(d.notas).toHaveLength(58);
    // Do4 en clave de sol: una línea adicional debajo del pentagrama.
    const do4 = d.notas.find((n) => n.mano === "MD" && n.nombre === "Do4")!;
    expect(do4.adicionales).toHaveLength(1);
    // 29 semicorcheas por mano: 7 grupos de 4 con barra y la última nota sola.
    expect(d.barras).toHaveLength(14);
    // 2/4: divisorias a los 2, 4 y 6 pulsos, más la final.
    expect(d.lineasDivisorias).toHaveLength(4);
    expect(d.digitacion).toEqual([]);

    const siB = disponer(secuenciaEscala("Si♭ mayor", "MD"), "Si♭ mayor", "2/4");
    expect(siB.armadura.map((a) => a.signo)).toEqual(["♭", "♭"]);
    expect(siB.notas.every((n) => n.accidente === null)).toBe(true);
  });

  it("PU-web-54: con la partitura transcrita, cada nota lleva su dedo junto a su mano", () => {
    const d = disponer(
      [
        { idx: 0, mano: "MD", midi: 60, claseAltura: 0, tiempoBeats: 0, dedo: 1 },
        { idx: 1, mano: "MI", midi: 48, claseAltura: 0, tiempoBeats: 0, dedo: 5 },
      ],
      "Do mayor",
      "2/4",
    );
    const [md, mi] = d.notas;
    const [dedoMd, dedoMi] = d.digitacion;
    expect(dedoMd).toMatchObject({ dedo: 1, x: md!.x });
    expect(dedoMd!.y).toBeLessThan(md!.y);
    expect(dedoMi).toMatchObject({ dedo: 5, x: mi!.x });
    expect(dedoMi!.y).toBeGreaterThan(mi!.y);
  });
});
