import type {
  Diagnostico,
  EventoDiagnosticable,
  RespuestaAnalisis,
  ResultadoDiagnostico,
} from "@skilltrack/core";
import { describe, expect, it } from "vitest";
import {
  accionSugerida,
  familiaDeEvento,
  indicadoresDeficientes,
  ordenarPorCriticidad,
  NOMBRE_INDICADOR,
  NOMBRE_VARIABLE,
  resumenEvaluable,
} from "./resultados.ts";

// Datos SINTÉTICOS.
const diag = (indicador: string, eventos: number[]): Diagnostico => ({
  indicador,
  clase: `ER-${indicador.charAt(4)}`,
  regla: `R-${indicador.slice(4)}-01`,
  eventos,
  mensaje: "pendiente de aprobación del panel",
});

function evento(idx: number, cambios: Partial<EventoDiagnosticable> = {}): EventoDiagnosticable {
  return {
    idx,
    mano: "MD",
    estado: "evaluado",
    ataque_ms: idx * 250,
    modalidad: "VA",
    nota: { estado: "correcta" },
    dedo: { estado: "correcto" },
    desfase_manos: null,
    tecla: { zona: 0.4 },
    rasgos: {},
    ...cambios,
  };
}

describe("pantalla de resultados", () => {
  it("PU-web-21: la corrección principal es la más crítica (§4.2: ritmo, notas, curvatura, digitación, tensión, posición)", () => {
    const orden = ordenarPorCriticidad([
      diag("IND-D2", [6]),
      diag("IND-C1", [5]),
      diag("IND-A1", [2]),
      diag("IND-B2", [4]),
      diag("IND-B3", [1, 3, 7]),
    ]);
    // Dentro de una clase, primero el que afecta a más eventos.
    expect(orden.map((d) => d.indicador)).toEqual([
      "IND-B3",
      "IND-B2",
      "IND-A1",
      "IND-C1",
      "IND-D2",
    ]);
  });

  it("PU-web-22: cada nota tiene su familia: nota, tiempo, mano/dedo, correcta o no evaluable", () => {
    const ds = [diag("IND-A1", [2]), diag("IND-B2", [2, 4]), diag("IND-C1", [5])];
    expect(familiaDeEvento(evento(2), ds)).toBe("nota");
    expect(familiaDeEvento(evento(4), ds)).toBe("tiempo");
    expect(familiaDeEvento(evento(5), ds)).toBe("mano");
    expect(familiaDeEvento(evento(0), ds)).toBe("correcto");
    expect(familiaDeEvento(evento(7, { estado: "no-evaluable" }), ds)).toBe("no-evaluable");
  });

  it("PU-web-23: el no evaluable sugiere una acción según su causa", () => {
    expect(accionSugerida("Ejecución incompleta", [])).toMatch(/completo/);
    const dudosas = [0, 1, 2].map((i) =>
      evento(i, { estado: "no-evaluable", nota: { estado: "dudosa" } }),
    );
    expect(accionSugerida("Menos del 70 % de las notas evaluables", dudosas)).toMatch(/silencioso/);
    const sinVer = [0, 1, 2].map((i) =>
      evento(i, { estado: "no-evaluable", nota: { estado: "faltante" } }),
    );
    expect(accionSugerida("Menos del 70 % de las notas evaluables", sinVer)).toMatch(/calibra/);
  });

  it("PU-web-24: los 12 indicadores y las 6 variables tienen el nombre de la taxonomía v0.1", () => {
    expect(Object.keys(NOMBRE_INDICADOR)).toHaveLength(12);
    expect(NOMBRE_INDICADOR["IND-B1"]).toBe("Cambio de tempo (aceleras o frenas)");
    expect(Object.values(NOMBRE_VARIABLE)).toEqual([
      "Notas",
      "Ritmo",
      "Digitación",
      "Lugar del dedo en la tecla",
      "Curvatura de los dedos",
      "Soltura de mano y muñeca",
    ]);
  });

  it("PU-web-25: los indicadores deficientes son los detectados; sin diagnóstico o no evaluable, null", () => {
    const sinError = { estado: "sin-error", motivo: null } as const;
    const diagnostico: ResultadoDiagnostico = {
      modo: "VA",
      version_reglas: 1,
      version_referencia: null,
      diagnosticos: [],
      cobertura: {},
      indicadores: {
        "IND-B2": { estado: "detectado", motivo: null },
        "IND-A1": { estado: "detectado", motivo: null },
        "IND-C1": sinError,
        "IND-E1": { estado: "no-evaluable", motivo: "No evaluable por diseño" },
      },
    };
    expect(indicadoresDeficientes(diagnostico, true)).toEqual(["IND-A1", "IND-B2"]);
    expect(indicadoresDeficientes(diagnostico, false)).toBeNull();
    expect(indicadoresDeficientes(null, true)).toBeNull();
    expect(
      indicadoresDeficientes({ ...diagnostico, indicadores: { "IND-C1": sinError } }, true),
    ).toEqual([]);
  });
});

describe("estado del intento con audio y visión (PRM-16 v2)", () => {
  // Datos SINTÉTICOS: 29 notas; el audio no resolvió ninguna (todas dudosas).
  const respuesta = (vistas: number, oidas = 0): RespuestaAnalisis => ({
    notas: [],
    visuales: [],
    acustico: null,
    porMano: null,
    eventos: [],
    duracionAnalisisMs: 0,
    resolucion: Array.from({ length: 29 }, (_, idx) => ({
      idx,
      mano: "MI" as const,
      modalidad: idx < oidas ? ("A" as const) : idx < vistas ? ("V" as const) : null,
    })),
  });

  it("PU-web-55: con el audio todo dudoso, las notas vistas hacen el intento evaluable", () => {
    expect(resumenEvaluable(respuesta(29), false)).toEqual({ pct: 100, ok: true, motivo: null });
  });

  it("PU-web-56: sin notas resueltas o incompleto no es evaluable y dice por qué", () => {
    expect(resumenEvaluable(respuesta(0), false)).toEqual({
      pct: 0,
      ok: false,
      motivo: "Menos del 70 % de las notas evaluables",
    });
    // 20 de 29 = 69 %: por debajo de PRM-16.
    expect(resumenEvaluable(respuesta(20), false).ok).toBe(false);
    expect(resumenEvaluable(respuesta(21), false).ok).toBe(true);
    expect(resumenEvaluable(respuesta(29), true).motivo).toBe("Ejecución incompleta");
  });
});
