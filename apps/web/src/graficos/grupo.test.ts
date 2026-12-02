import type { EstudianteDelGrupo, IntentoGuardado } from "@skilltrack/contracts";
import { describe, expect, it } from "vitest";
import { celdaDeError, celdasDeTendencia, ordenarYFiltrar } from "./grupo.ts";

const estudiante = (
  id: number,
  nombre: string,
  n: number,
  errores: [string, number, string[]][],
): EstudianteDelGrupo =>
  ({
    estudiante_id: id,
    nombre_visible: nombre,
    intentos_considerados: n,
    errores: errores.map(([clase, k, indicadores]) => ({
      clase,
      intentos_con_error: k,
      indicadores,
    })),
  }) as EstudianteDelGrupo;

const GRUPO = [
  estudiante(1, "Ana", 4, [["ER-B", 1, ["IND-B2"]]]),
  estudiante(2, "Bruno", 4, [["ER-B", 4, ["IND-B2"]]]),
  estudiante(3, "Carla", 4, []),
];

describe("Mi grupo v3 (sin rankings)", () => {
  it("PU-web-59: ordena solo por nombre y filtra quiénes tienen un error, nunca por cuántos", () => {
    const nombres = (l: EstudianteDelGrupo[]) => l.map((e) => e.nombre_visible);
    expect(nombres(ordenarYFiltrar(GRUPO, "az", null))).toEqual(["Ana", "Bruno", "Carla"]);
    expect(nombres(ordenarYFiltrar(GRUPO, "za", null))).toEqual(["Carla", "Bruno", "Ana"]);
    // Bruno tiene el error en más intentos, pero el filtro conserva el orden por nombre.
    expect(nombres(ordenarYFiltrar(GRUPO, "az", "ER-B"))).toEqual(["Ana", "Bruno"]);
    expect(nombres(ordenarYFiltrar(GRUPO, "az", "ER-A"))).toEqual([]);
  });

  it("PU-web-60: cada celda dice el valor con palabras, su tono y el detalle para el tooltip", () => {
    expect(celdaDeError(GRUPO[1]!, "ER-B")).toEqual({
      texto: "En 4 de 4",
      indicadores: "Tropiezo o pausa",
      escalon: 4,
      detalle: "Bruno · Ritmo: en 4 de sus últimos 4 intentos (Tropiezo o pausa)",
    });
    expect(celdaDeError(GRUPO[2]!, "ER-B")).toEqual({
      texto: "—",
      indicadores: "",
      escalon: 0,
      detalle: "Carla · Ritmo: sin el error en sus últimos 4 intentos",
    });
  });

  it("PU-web-61: la tendencia da el % de la última semana, su nivel escrito, el cambio y la serie", () => {
    const intento = (fecha: string, pct: number) =>
      ({
        estado: "evaluado",
        iniciado_en: fecha,
        calificacion: [{ clase: "ER-A", nivel: "en-desarrollo", pct }],
      }) as unknown as IntentoGuardado;
    const celdas = celdasDeTendencia(
      [intento("2026-11-03T15:00:00Z", 70), intento("2026-11-10T15:00:00Z", 95)],
      "Ana",
    );
    expect(celdas["ER-A"]).toEqual({
      texto: "95 %",
      nivel: "logrado",
      cambio: "sube 25 puntos",
      serie: "70 %, 95 %",
      detalle: "Ana · Notas por semana: 70 %, 95 %. Última: 95 % (Logrado), sube 25 puntos.",
    });
    expect(celdas["ER-B"]).toEqual({
      texto: "—",
      nivel: "no-evaluado",
      cambio: null,
      serie: "",
      detalle: "Ana · Ritmo: sin datos.",
    });
  });
});
