import {
  Asignacion,
  ClaveRestablecida,
  MiPlan,
  UsuarioCreado,
  UsuarioListado,
} from "@skilltrack/contracts";
import {
  GraduationCap,
  KeyRound,
  Link2,
  Link2Off,
  UserPlus,
  UserRoundX,
  UsersRound,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { ErrorApi, pedir } from "../api.ts";
import { Cargado, fechaLegible, useCarga } from "../componentes.tsx";
import { useSesion } from "../sesion.tsx";
import { BarraHerramientas, Boton, PaginaCabecera, PanelLateral, useAviso } from "../ui/base.tsx";
import { TarjetaResumen } from "../ui/portada.tsx";

const NOMBRE_ROL = {
  admin_inst: "Administrador",
  docente: "Docente",
  estudiante: "Estudiante",
  investigador: "Investigador",
};

function mensaje(e: unknown): string {
  if (e instanceof ErrorApi) {
    // 409: usuario repetido o límite del plan; la API dice cuál, con un mensaje claro.
    if (e.estado === 409) return e.message || "Ese nombre de usuario ya existe.";
    const campos = e.campos();
    if (Object.keys(campos).length) {
      return Object.entries(campos)
        .map(([campo, msg]) => `${campo}: ${msg}`)
        .join(" · ");
    }
    return e.message;
  }
  return "No se pudo completar la operación. Revisa tu conexión.";
}

/** Clave temporal: se muestra una sola vez y no se puede volver a consultar. */
function ClaveUnaVez({ usuario, clave }: { usuario: string; clave: string }) {
  return (
    <div className="aviso" role="status" data-clave-temporal={clave}>
      <p>
        Clave temporal de <strong>{usuario}</strong>: <code>{clave}</code>
      </p>
      <p>Anótala ahora: no se volverá a mostrar. Se pedirá cambiarla en el primer ingreso.</p>
    </div>
  );
}

export function Usuarios() {
  const { estado } = useSesion();
  const institucionId =
    estado.tipo === "activo"
      ? estado.usuario.membresias.find((m) => m.rol === "admin_inst")?.institucion_id
      : undefined;
  const base = `/instituciones/${institucionId}`;
  const { carga, recargar } = useCarga(
    () =>
      Promise.all([
        pedir("GET", `${base}/usuarios`, z.array(UsuarioListado)),
        pedir("GET", `${base}/asignaciones`, z.array(Asignacion)),
        pedir("GET", `${base}/mi-plan`, MiPlan),
      ]),
    [base],
  );
  const [clave, setClave] = useState<{ usuario: string; clave: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const avisar = useAviso();
  const [panel, setPanel] = useState<"usuario" | "asignacion" | null>(null);

  async function crearUsuario(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const datos = new FormData(formulario);
    const email = String(datos.get("email") ?? "").trim();
    try {
      const creado = await pedir("POST", `${base}/usuarios`, UsuarioCreado, {
        usuario: String(datos.get("usuario")).trim(),
        nombre_visible: String(datos.get("nombre_visible")).trim(),
        email: email || null,
        es_menor: datos.get("es_menor") === "on",
        rol: datos.get("rol"),
      });
      setClave({ usuario: creado.usuario, clave: creado.clave_temporal });
      setError(null);
      formulario.reset();
      setPanel(null);
      await recargar();
    } catch (e) {
      setError(mensaje(e));
    }
  }

  async function asignar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    try {
      await pedir("POST", `${base}/asignaciones`, Asignacion, {
        docente_id: Number(datos.get("docente_id")),
        estudiante_id: Number(datos.get("estudiante_id")),
      });
      setError(null);
      avisar("Asignación creada");
      setPanel(null);
      await recargar();
    } catch (e) {
      setError(mensaje(e));
    }
  }

  async function cerrar(asignacion: Asignacion) {
    await pedir("POST", `${base}/asignaciones/${asignacion.id}/cerrar`, Asignacion);
    await recargar();
  }

  async function restablecer(usuario: UsuarioListado) {
    const r = await pedir(
      "POST",
      `/estudiantes/${usuario.id}/restablecer-clave`,
      ClaveRestablecida,
    );
    setClave({ usuario: usuario.usuario, clave: r.clave_temporal });
  }

  const [busqueda, setBusqueda] = useState("");
  const [rol, setRol] = useState<string>("");

  return (
    <section className="pila-secciones">
      <PaginaCabecera
        titulo="Usuarios"
        accion={
          <div className="accesos">
            <Boton icono={UserPlus} onClick={() => setPanel("usuario")}>
              Crear usuario
            </Boton>
            <Boton variante="secundario" icono={UsersRound} onClick={() => setPanel("asignacion")}>
              Asignar estudiante
            </Boton>
          </div>
        }
      />
      {clave && <ClaveUnaVez {...clave} />}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <Cargado carga={carga}>
        {([usuarios, asignaciones, plan]) => {
          const docentes = usuarios.filter((u) => u.roles.includes("docente"));
          const estudiantes = usuarios.filter((u) => u.roles.includes("estudiante"));
          const nombre = (id: number) => usuarios.find((u) => u.id === id)?.nombre_visible ?? id;
          const vigentes = asignaciones.filter((a) => !a.hasta);
          const conDocente = new Set(vigentes.map((a) => a.estudiante_id));
          const sinDocente = estudiantes.filter((e) => !conDocente.has(e.id)).length;
          const deLimite = (n: number, limite: number | null) =>
            limite === null ? String(n) : `${n} de ${limite}`;
          const texto = busqueda.trim().toLowerCase();
          const personas = usuarios.filter(
            (u) =>
              (!texto || `${u.nombre_visible} ${u.usuario}`.toLowerCase().includes(texto)) &&
              (!rol || u.roles.includes(rol as (typeof u.roles)[number])),
          );
          return (
            <>
              <section className="resumen resumen-4" aria-label="Resumen">
                <TarjetaResumen
                  icono={UsersRound}
                  etiqueta="Docentes"
                  valor={deLimite(plan.docentes, plan.limite_docentes)}
                  detalle={plan.limite_docentes === null ? "Límite del plan: —" : "Límite del plan"}
                  data-indicador="docentes"
                />
                <TarjetaResumen
                  icono={GraduationCap}
                  etiqueta="Estudiantes"
                  valor={deLimite(plan.estudiantes, plan.limite_estudiantes)}
                  detalle={
                    plan.limite_estudiantes === null ? "Límite del plan: —" : "Límite del plan"
                  }
                  data-indicador="estudiantes"
                />
                <TarjetaResumen
                  icono={UserRoundX}
                  etiqueta="Estudiantes sin docente"
                  valor={sinDocente}
                  detalle={sinDocente ? "Asígnalos a un docente" : "Todos tienen docente"}
                  data-indicador="sin-docente"
                />
                <TarjetaResumen
                  icono={Link2}
                  etiqueta="Asignaciones vigentes"
                  valor={vigentes.length}
                  detalle={`${asignaciones.length - vigentes.length} cerradas`}
                  data-indicador="asignaciones"
                />
              </section>

              <section aria-labelledby="t-personas">
                <h2 id="t-personas">Personas de la institución</h2>
                <BarraHerramientas>
                  <label>
                    Buscar por nombre o usuario
                    <input
                      type="search"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                    />
                  </label>
                  <label>
                    Rol
                    <select value={rol} onChange={(e) => setRol(e.target.value)}>
                      <option value="">Todos</option>
                      {Object.entries(NOMBRE_ROL).map(([valor, n]) => (
                        <option key={valor} value={valor}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </BarraHerramientas>
                <div className="tabla-contenedor" tabIndex={0} role="region" aria-label="Personas">
                  <table className="tabla" aria-label="Personas">
                    <thead>
                      <tr>
                        <th>Persona</th>
                        <th>Usuario</th>
                        <th>Rol</th>
                        <th>
                          <span className="visualmente-oculto">Acciones</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {personas.map((u) => (
                        <tr key={u.id} data-persona={u.usuario}>
                          <th scope="row">{u.nombre_visible}</th>
                          <td>{u.usuario}</td>
                          <td>
                            {u.roles.map((r) => NOMBRE_ROL[r]).join(", ")}
                            {u.es_menor && " · menor de edad"}
                          </td>
                          <td className="acciones">
                            {u.roles.includes("estudiante") && (
                              <Boton
                                variante="secundario"
                                icono={KeyRound}
                                aria-label={`Restablecer contraseña de ${u.nombre_visible}`}
                                onClick={() => void restablecer(u)}
                              >
                                Restablecer contraseña
                              </Boton>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {personas.length === 0 && <p className="suave">Nadie coincide con la búsqueda.</p>}
              </section>

              <section aria-labelledby="t-asignaciones">
                <h2 id="t-asignaciones">Asignaciones</h2>
                <div
                  className="tabla-contenedor"
                  tabIndex={0}
                  role="region"
                  aria-label="Asignaciones"
                >
                  <table className="tabla" aria-label="Asignaciones">
                    <thead>
                      <tr>
                        <th>Docente</th>
                        <th>Estudiante</th>
                        <th>Vigencia</th>
                        <th>
                          <span className="visualmente-oculto">Acciones</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {asignaciones.map((a) => (
                        <tr key={a.id}>
                          <th scope="row">{nombre(a.docente_id)}</th>
                          <td>{nombre(a.estudiante_id)}</td>
                          <td>
                            Desde {fechaLegible(a.desde)}
                            {a.hasta ? ` · cerrada el ${fechaLegible(a.hasta)}` : " · vigente"}
                          </td>
                          <td className="acciones">
                            {!a.hasta && (
                              <Boton
                                variante="secundario"
                                icono={Link2Off}
                                onClick={() => void cerrar(a)}
                              >
                                Cerrar asignación
                              </Boton>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <PanelLateral
                abierto={panel === "usuario"}
                titulo="Crear usuario"
                alCerrar={() => setPanel(null)}
              >
                <form aria-label="Crear usuario" onSubmit={(e) => void crearUsuario(e)}>
                  <label>
                    Nombre visible
                    <input name="nombre_visible" required maxLength={120} />
                  </label>
                  <label>
                    Usuario (minúsculas, números, punto o guion)
                    <input name="usuario" required pattern="[a-z0-9._\-]{3,64}" />
                  </label>
                  <label>
                    Correo (opcional)
                    <input name="email" type="email" />
                  </label>
                  <label>
                    Rol
                    <select name="rol" defaultValue="estudiante">
                      {Object.entries(NOMBRE_ROL).map(([valor, n]) => (
                        <option key={valor} value={valor}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="fila">
                    <input name="es_menor" type="checkbox" /> Menor de edad
                  </label>
                  <Boton type="submit" icono={UserPlus}>
                    Crear usuario
                  </Boton>
                </form>
              </PanelLateral>

              <PanelLateral
                abierto={panel === "asignacion"}
                titulo="Asignar estudiante a docente"
                alCerrar={() => setPanel(null)}
              >
                <form aria-label="Asignar estudiante" onSubmit={(e) => void asignar(e)}>
                  <label>
                    Docente
                    <select name="docente_id" required>
                      {docentes.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nombre_visible}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Estudiante
                    <select name="estudiante_id" required>
                      {estudiantes.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nombre_visible}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Boton type="submit" icono={UsersRound}>
                    Asignar
                  </Boton>
                </form>
              </PanelLateral>
            </>
          );
        }}
      </Cargado>
    </section>
  );
}
