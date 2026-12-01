import type { UsuarioActual } from "@skilltrack/contracts";
import { describe, expect, it } from "vitest";
import { destinosDe, inicioDe, pestanasDe, rutaDe } from "./navegacion.ts";

function usuario(rolesInst: string[], superadmin = false): UsuarioActual {
  return {
    id: 1,
    usuario: "persona.demo",
    nombre_visible: "Persona",
    superadmin,
    clave_temporal: false,
    pago_pendiente: false,
    membresias: rolesInst.map((rol) => ({ institucion_id: 1, institucion: "Demo", rol })),
  } as unknown as UsuarioActual;
}

const textos = (lista: { texto: string }[]) => lista.map((d) => d.texto);

describe("navegación v3 (ADR-006)", () => {
  it("PU-nav-01: el logo lleva al inicio del rol", () => {
    expect(inicioDe(usuario(["estudiante"])).a).toBe("/inicio");
    expect(inicioDe(usuario(["docente"])).a).toBe("/inicio");
    expect(inicioDe(usuario(["admin_inst"])).a).toBe("/usuarios");
    expect(inicioDe(usuario([], true)).a).toBe("/admin/planes");
    expect(inicioDe(null).a).toBe("/");
  });

  it("PU-nav-02: en el celular, hasta 4 destinos del rol más «Más», que guarda el resto y el perfil", () => {
    const estudiante = pestanasDe(destinosDe(usuario(["estudiante"])));
    expect(textos(estudiante.visibles)).toEqual([
      "Inicio",
      "Mis tareas",
      "Ejercicios",
      "Mi progreso",
    ]);
    expect(textos(estudiante.mas)).toEqual(["Perfil"]);

    const docente = pestanasDe(destinosDe(usuario(["docente"])));
    expect(textos(docente.visibles)).toEqual([
      "Inicio",
      "Mis estudiantes",
      "Mi grupo",
      "Ejercicios",
    ]);

    const admin = pestanasDe(destinosDe(usuario(["admin_inst"])));
    expect(textos(admin.visibles)).toEqual(["Usuarios", "Mi plan"]);
    expect(textos(admin.mas)).toEqual(["Perfil"]);

    // Varios roles: lo que no cabe en las 4 pestañas pasa a «Más».
    const varios = pestanasDe(destinosDe(usuario(["docente", "admin_inst"])));
    expect(varios.visibles).toHaveLength(4);
    expect(textos(varios.mas)).toEqual(["Usuarios", "Mi plan", "Perfil"]);
  });

  it("PU-nav-03: la etiqueta corta de cada pestaña está contenida en su nombre accesible", () => {
    for (const d of destinosDe(usuario(["estudiante", "docente", "admin_inst"], true))) {
      expect(d.texto.toLowerCase()).toContain(d.corto.toLowerCase());
    }
  });

  it("PU-nav-04: cada pantalla secundaria sabe a qué pantalla volver y arma las migas", () => {
    const inicio = inicioDe(usuario(["estudiante"]));
    expect(rutaDe("/tareas/12", inicio)).toEqual({
      padre: { a: "/tareas", texto: "Mis tareas" },
      migas: [
        { a: "/inicio", texto: "Inicio" },
        { a: "/tareas", texto: "Mis tareas" },
      ],
      actual: "Tarea",
    });
    expect(rutaDe("/catalogo/EJ-01", inicio)?.padre).toEqual({
      a: "/catalogo",
      texto: "Ejercicios",
    });
    expect(rutaDe("/microfono", inicio)?.padre).toEqual({ a: "/perfil", texto: "Perfil" });
    const docente = inicioDe(usuario(["docente"]));
    expect(rutaDe("/estudiantes/4", docente)?.actual).toBe("Ficha del estudiante");
    // Las pantallas principales no tienen «Volver».
    for (const principal of ["/inicio", "/tareas", "/estudiantes", "/usuarios", "/perfil"]) {
      expect(rutaDe(principal, inicio), principal).toBeNull();
    }
  });

  it("PU-nav-05: en las páginas públicas se vuelve al inicio público, sin repetirlo en las migas", () => {
    const publico = inicioDe(null);
    expect(rutaDe("/solicitar-acceso", publico)).toEqual({
      padre: { a: "/", texto: "Inicio" },
      migas: [{ a: "/", texto: "Inicio" }],
      actual: "Solicitar acceso",
    });
    expect(rutaDe("/registro", publico)?.padre).toEqual({ a: "/planes", texto: "Planes" });
    expect(rutaDe("/terminos", publico)?.padre).toEqual({ a: "/registro", texto: "Registro" });
  });
});
