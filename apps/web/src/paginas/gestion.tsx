import {
  ConvenioCodigo,
  CuentaPendiente,
  InstitucionCreada,
  InstitucionListada,
  MiPago,
  MiPlan,
  Plan,
  ResumenPagos,
  SolicitudAcceso,
  Suscripcion,
  type Periodo,
} from "@skilltrack/contracts";
import {
  Banknote,
  Building2,
  BadgeCheck,
  ClipboardList,
  Inbox,
  UserRoundCheck,
  CheckCheck,
  CircleCheck,
  TicketPercent,
  CircleOff,
  Pencil,
  Plus,
  QrCode,
  Save,
  Sparkles,
} from "lucide-react";
import { useCallback, useState } from "react";
import { NavLink, useSearchParams } from "react-router";
import { z } from "zod";
import { ErrorApi, pedir } from "../api.ts";
import { Cargado, fechaLegible, useCarga } from "../componentes.tsx";
import { useSesion } from "../sesion.tsx";
import {
  BarraHerramientas,
  Boton,
  Chip,
  EnlaceBoton,
  EstadoVista,
  PaginaCabecera,
  PanelLateral,
  useAviso,
} from "../ui/base.tsx";
import { SeccionCabecera, TarjetaResumen } from "../ui/portada.tsx";
import { PagoConQr } from "./pago.tsx";
import { limiteTexto, precioTexto } from "./planes.tsx";

/**
 * HU-39 (ADR-004): gestión de planes, instituciones y convenios (superadministrador), "Mi plan"
 * (administrador de la institución) y solicitudes de acceso. Ningún precio ni límite se inventa:
 * vacío es "—".
 */

/** "2026-11" → "noviembre de 2026". */
const mesLegible = (mes: string) =>
  new Date(`${mes}-15T12:00:00`).toLocaleDateString("es-BO", { month: "long", year: "numeric" });

/**
 * Inicio del superadministrador (diseño v3): cuentas pendientes de pago, suscripciones activas,
 * solicitudes nuevas y pagos del mes, con accesos rápidos.
 */
export function TableroSuperadmin() {
  const { carga } = useCarga(
    () =>
      Promise.all([
        pedir("GET", "/admin/cuentas-pendientes", z.array(CuentaPendiente)),
        pedir("GET", "/admin/suscripciones", z.array(Suscripcion)),
        pedir("GET", "/admin/solicitudes-acceso", z.array(SolicitudAcceso)),
        pedir("GET", "/admin/pagos/resumen", ResumenPagos),
      ]),
    [],
  );
  return (
    <section className="panel">
      <PaginaCabecera
        titulo="Inicio"
        detalle="Cuentas, suscripciones y pagos de SkillTrack-Piano."
      />
      <Cargado carga={carga}>
        {([cuentas, suscripciones, solicitudes, pagos]) => {
          const activas = suscripciones.filter((s) => s.estado === "activa").length;
          const nuevas = solicitudes.filter((s) => !s.atendida).length;
          return (
            <>
              <section className="resumen resumen-4" aria-label="Resumen">
                <TarjetaResumen
                  icono={ClipboardList}
                  etiqueta="Cuentas pendientes de pago"
                  valor={cuentas.length}
                  detalle={cuentas.length ? "Esperan que se verifique el pago" : "Ninguna"}
                  data-indicador="cuentas"
                />
                <TarjetaResumen
                  icono={UserRoundCheck}
                  etiqueta="Suscripciones activas"
                  valor={activas}
                  detalle={`De ${suscripciones.length} en total`}
                  data-indicador="suscripciones"
                />
                <TarjetaResumen
                  icono={Inbox}
                  etiqueta="Solicitudes nuevas"
                  valor={nuevas}
                  detalle={nuevas ? "Sin atender todavía" : "Todas atendidas"}
                  data-indicador="solicitudes"
                />
                <TarjetaResumen
                  icono={Banknote}
                  etiqueta="Pagos del mes"
                  valor={pagos.pagos}
                  detalle={`${montoTexto(pagos.total_bs)} en ${mesLegible(pagos.mes)}`}
                  data-indicador="pagos"
                />
              </section>
              <SeccionCabecera titulo="Accesos rápidos" />
              <div className="accesos">
                <EnlaceBoton to="/admin/solicitudes" icono={BadgeCheck}>
                  Verificar pagos pendientes
                </EnlaceBoton>
                <EnlaceBoton to="/admin/planes?nuevo=plan" variante="secundario" icono={Plus}>
                  Nuevo plan
                </EnlaceBoton>
                <EnlaceBoton
                  to="/admin/convenios?nuevo=convenio"
                  variante="secundario"
                  icono={TicketPercent}
                >
                  Nuevo convenio
                </EnlaceBoton>
                <EnlaceBoton to="/admin/solicitudes" variante="secundario" icono={CheckCheck}>
                  Ver solicitudes
                </EnlaceBoton>
              </div>
            </>
          );
        }}
      </Cargado>
    </section>
  );
}

const ESTADO_SUSCRIPCION: Record<Suscripcion["estado"], string> = {
  pendiente: "Pendiente",
  activa: "Activa",
  vencida: "Vencida",
  cancelada: "Cancelada",
};

function mensajeDe(e: unknown): string {
  if (e instanceof ErrorApi) {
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

/** Monto en Bs sin periodo; null es "sin definir". */
const montoTexto = (monto: number | null) =>
  monto === null ? "Bs —" : `Bs ${monto.toLocaleString("es-BO", { minimumFractionDigits: 2 })}`;

const texto = (d: FormData, campo: string) => String(d.get(campo) ?? "").trim();
const numeroONulo = (d: FormData, campo: string) => {
  const v = texto(d, campo);
  return v === "" ? null : Number(v);
};
const textoONulo = (d: FormData, campo: string) => texto(d, campo) || null;

function datosPlan(d: FormData) {
  return {
    nombre: texto(d, "nombre"),
    descripcion: texto(d, "descripcion"),
    beneficios: texto(d, "beneficios")
      .split("\n")
      .map((b) => b.trim())
      .filter(Boolean),
    precio_bs: numeroONulo(d, "precio_bs"),
    periodo: texto(d, "periodo") as Periodo,
    limite_docentes: numeroONulo(d, "limite_docentes"),
    limite_estudiantes: numeroONulo(d, "limite_estudiantes"),
    destacado: d.get("destacado") === "on",
    activo: d.get("activo") === "on",
  };
}

/** Campos de un plan; vacío en precio o límites = sin definir ("—"). */
function CamposPlan({ plan }: { plan?: Plan }) {
  return (
    <>
      <label>
        Nombre
        <input name="nombre" required maxLength={80} defaultValue={plan?.nombre} />
      </label>
      <label>
        Descripción
        <input name="descripcion" required maxLength={240} defaultValue={plan?.descripcion} />
      </label>
      <label>
        Beneficios (uno por línea)
        <textarea name="beneficios" rows={4} defaultValue={plan?.beneficios.join("\n")} />
      </label>
      <label>
        Precio en Bs (vacío: sin definir)
        <input
          name="precio_bs"
          type="number"
          min={0}
          step="0.01"
          defaultValue={plan?.precio_bs ?? ""}
        />
      </label>
      <label>
        Periodo
        <select name="periodo" defaultValue={plan?.periodo ?? "mensual"}>
          <option value="mensual">Mensual</option>
          <option value="anual">Anual</option>
        </select>
      </label>
      <label>
        Límite de docentes (vacío: sin definir)
        <input
          name="limite_docentes"
          type="number"
          min={1}
          defaultValue={plan?.limite_docentes ?? ""}
        />
      </label>
      <label>
        Límite de estudiantes (vacío: sin definir)
        <input
          name="limite_estudiantes"
          type="number"
          min={1}
          defaultValue={plan?.limite_estudiantes ?? ""}
        />
      </label>
      <label className="fila">
        <input name="destacado" type="checkbox" defaultChecked={plan?.destacado ?? false} />{" "}
        Recomendado
      </label>
      <label className="fila">
        <input name="activo" type="checkbox" defaultChecked={plan?.activo ?? true} /> Activo
        (visible en la página de inicio)
      </label>
    </>
  );
}

/** Pestañas de la gestión del superadministrador (diseño v3): Planes · Convenios · Solicitudes. */
function PestanasGestion() {
  return (
    <nav className="pestanas-pagina" aria-label="Secciones de gestión">
      <NavLink to="/admin/planes">Planes</NavLink>
      <NavLink to="/admin/convenios">Convenios</NavLink>
      <NavLink to="/admin/solicitudes">Solicitudes</NavLink>
    </nav>
  );
}

/** Texto en minúsculas y sin tildes, para buscar sin importar cómo se escribió. */
const normalizar = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const coincide = (busqueda: string, ...campos: (string | null | undefined)[]) =>
  normalizar(campos.filter(Boolean).join(" ")).includes(normalizar(busqueda.trim()));

/** Panel abierto: ninguno, uno de alta o la edición de un registro. */
type Abierto<T extends string> = T | null;

/** Lee `?nuevo=…` (los accesos rápidos del inicio abren el panel de alta). */
function usePanelInicial<T extends string>(
  validos: readonly T[],
): [Abierto<T>, (p: Abierto<T>) => void] {
  const [parametros, setParametros] = useSearchParams();
  const pedido = parametros.get("nuevo") as T | null;
  const [abierto, setAbierto] = useState<Abierto<T>>(
    pedido && validos.includes(pedido) ? pedido : null,
  );
  const cambiar = (p: Abierto<T>) => {
    setAbierto(p);
    if (p === null && parametros.has("nuevo")) setParametros({}, { replace: true });
  };
  return [abierto, cambiar];
}

/** Errores y avisos de las operaciones de gestión; cierra el panel si todo salió bien. */
function useOperacion(recargar: () => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const avisar = useAviso();
  async function enviar(accion: () => Promise<unknown>, aviso: string, alTerminar?: () => void) {
    try {
      await accion();
      setError(null);
      avisar(aviso);
      alTerminar?.();
      await recargar();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }
  const mensaje = error && (
    <p className="error" role="alert">
      {error}
    </p>
  );
  return { enviar, mensaje, setError };
}

export function GestionPlanes() {
  const { carga, recargar } = useCarga(() => pedir("GET", "/admin/planes", z.array(Plan)), []);
  const { enviar, mensaje } = useOperacion(recargar);
  const [panel, setPanel] = usePanelInicial(["plan"] as const);
  const [editando, setEditando] = useState<Plan | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<"todos" | "activos" | "inactivos">("todos");

  return (
    <section className="pila-secciones">
      <PestanasGestion />
      <PaginaCabecera
        titulo="Planes"
        detalle="Los planes activos se muestran en la página de inicio. Un precio o un límite vacío aparece como «—»."
        accion={
          <Boton icono={Plus} onClick={() => setPanel("plan")}>
            Nuevo plan
          </Boton>
        }
      />
      {mensaje}
      <Cargado carga={carga}>
        {(planes) => {
          const visibles = planes.filter(
            (p) =>
              coincide(busqueda, p.nombre, p.descripcion) &&
              (estado === "todos" || p.activo === (estado === "activos")),
          );
          return (
            <>
              <BarraHerramientas>
                <label>
                  Buscar plan
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                  />
                </label>
                <label>
                  Estado
                  <select
                    value={estado}
                    onChange={(e) => setEstado(e.target.value as typeof estado)}
                  >
                    <option value="todos">Todos</option>
                    <option value="activos">Activos</option>
                    <option value="inactivos">Inactivos</option>
                  </select>
                </label>
              </BarraHerramientas>
              <div className="tabla-contenedor" tabIndex={0} role="region" aria-label="Planes">
                <table className="tabla" aria-label="Planes">
                  <thead>
                    <tr>
                      <th>Plan</th>
                      <th>Precio</th>
                      <th>Docentes</th>
                      <th>Estudiantes</th>
                      <th>Estado</th>
                      <th>
                        <span className="visualmente-oculto">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((p) => (
                      <tr key={p.id} data-plan={p.nombre}>
                        <th scope="row">
                          <span className="tarjeta-titulo">{p.nombre}</span>
                          <span className="suave">{p.descripcion}</span>
                        </th>
                        <td>{precioTexto(p)}</td>
                        <td>{limiteTexto(p.limite_docentes)}</td>
                        <td>{limiteTexto(p.limite_estudiantes)}</td>
                        <td>
                          <Chip
                            tono={p.activo ? "correcto" : "no-evaluable"}
                            icono={p.activo ? CircleCheck : CircleOff}
                          >
                            {p.activo ? "Activo" : "Inactivo"}
                          </Chip>{" "}
                          {p.destacado && <Chip icono={Sparkles}>Recomendado</Chip>}
                        </td>
                        <td className="acciones">
                          <Boton
                            variante="secundario"
                            icono={Pencil}
                            aria-label={`Editar ${p.nombre}`}
                            onClick={() => setEditando(p)}
                          >
                            Editar
                          </Boton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {visibles.length === 0 && (
                <p className="suave">Ningún plan coincide con la búsqueda.</p>
              )}
            </>
          );
        }}
      </Cargado>

      <PanelLateral abierto={panel === "plan"} titulo="Nuevo plan" alCerrar={() => setPanel(null)}>
        <form
          aria-label="Nuevo plan"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            void enviar(
              () => pedir("POST", "/admin/planes", Plan, datosPlan(d)),
              "Plan creado",
              () => setPanel(null),
            );
          }}
        >
          <CamposPlan />
          <Boton type="submit" icono={Plus}>
            Crear plan
          </Boton>
        </form>
      </PanelLateral>

      <PanelLateral
        abierto={editando !== null}
        titulo={editando ? `Editar ${editando.nombre}` : "Editar plan"}
        alCerrar={() => setEditando(null)}
      >
        {editando && (
          <form
            aria-label={`Editar ${editando.nombre}`}
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void enviar(
                () => pedir("PATCH", `/admin/planes/${editando.id}`, Plan, datosPlan(d)),
                "Plan guardado",
                () => setEditando(null),
              );
            }}
          >
            <CamposPlan plan={editando} />
            <Boton type="submit" icono={Save}>
              Guardar
            </Boton>
          </form>
        )}
      </PanelLateral>
    </section>
  );
}

export function GestionConvenios() {
  const { carga, recargar } = useCarga(
    () =>
      Promise.all([
        pedir("GET", "/admin/planes", z.array(Plan)),
        pedir("GET", "/admin/instituciones", z.array(InstitucionListada)),
        pedir("GET", "/admin/suscripciones", z.array(Suscripcion)),
        pedir("GET", "/admin/convenios", z.array(ConvenioCodigo)),
      ]),
    [],
  );
  const { enviar, mensaje, setError } = useOperacion(recargar);
  const [panel, setPanel] = usePanelInicial(["convenio", "suscripcion", "institucion"] as const);
  const [clave, setClave] = useState<InstitucionCreada | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<Suscripcion["estado"] | "todos">("todos");

  return (
    <section className="pila-secciones">
      <PestanasGestion />
      <PaginaCabecera
        titulo="Convenios"
        detalle="Suscripciones de cada institución, convenios especiales y códigos de convenio."
        accion={
          <div className="accesos">
            <Boton icono={TicketPercent} onClick={() => setPanel("convenio")}>
              Nuevo convenio
            </Boton>
            <Boton variante="secundario" icono={Plus} onClick={() => setPanel("suscripcion")}>
              Nueva suscripción
            </Boton>
            <Boton variante="secundario" icono={Building2} onClick={() => setPanel("institucion")}>
              Nueva institución
            </Boton>
          </div>
        }
      />
      {mensaje}
      {clave && (
        <div className="aviso" role="status" data-clave-temporal={clave.clave_temporal}>
          <p>
            Clave temporal de <strong>{clave.admin_usuario}</strong>:{" "}
            <code>{clave.clave_temporal}</code>
          </p>
          <p>Anótala ahora: no se volverá a mostrar.</p>
        </div>
      )}
      <Cargado carga={carga}>
        {([planes, instituciones, suscripciones, convenios]) => {
          const susVisibles = suscripciones.filter(
            (s) =>
              coincide(busqueda, s.institucion, s.plan, s.condiciones) &&
              (estado === "todos" || s.estado === estado),
          );
          const conVisibles = convenios.filter((c) => coincide(busqueda, c.codigo, c.plan));
          const instVisibles = instituciones.filter((i) => coincide(busqueda, i.nombre));
          return (
            <>
              <BarraHerramientas>
                <label>
                  Buscar institución, plan o código
                  <input
                    type="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                  />
                </label>
                <label>
                  Estado de la suscripción
                  <select
                    value={estado}
                    onChange={(e) => setEstado(e.target.value as typeof estado)}
                  >
                    <option value="todos">Todos</option>
                    {Object.entries(ESTADO_SUSCRIPCION).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </BarraHerramientas>

              <section aria-labelledby="t-suscripciones">
                <h2 id="t-suscripciones">Suscripciones y convenios</h2>
                {susVisibles.length === 0 ? (
                  <p className="suave">Ninguna suscripción coincide.</p>
                ) : (
                  <div
                    className="tabla-contenedor"
                    tabIndex={0}
                    role="region"
                    aria-label="Suscripciones"
                  >
                    <table className="tabla" aria-label="Suscripciones">
                      <thead>
                        <tr>
                          <th>Institución</th>
                          <th>Plan</th>
                          <th>Estado</th>
                          <th>Vigencia</th>
                          <th>Convenio</th>
                        </tr>
                      </thead>
                      <tbody>
                        {susVisibles.map((s) => (
                          <tr key={s.id} data-suscripcion={s.id}>
                            <th scope="row">{s.institucion}</th>
                            <td>{s.plan}</td>
                            <td>
                              <select
                                aria-label={`Estado de la suscripción de ${s.institucion}`}
                                value={s.estado}
                                onChange={(e) =>
                                  void enviar(
                                    () =>
                                      pedir("PATCH", `/admin/suscripciones/${s.id}`, Suscripcion, {
                                        estado: e.target.value,
                                      }),
                                    "Estado actualizado",
                                  )
                                }
                              >
                                {Object.entries(ESTADO_SUSCRIPCION).map(([v, n]) => (
                                  <option key={v} value={v}>
                                    {n}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              {s.inicio ? fechaLegible(s.inicio) : "—"} –{" "}
                              {s.fin ? fechaLegible(s.fin) : "—"}
                            </td>
                            <td>
                              {s.convenio
                                ? `Sí · ${s.condiciones ?? "sin condiciones escritas"} · Docentes: ${limiteTexto(s.limite_docentes)} · Estudiantes: ${limiteTexto(s.limite_estudiantes)}`
                                : "No"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section aria-labelledby="t-convenios">
                <h2 id="t-convenios">Convenios con código</h2>
                <p className="suave">
                  Un código válido en el registro asigna el plan y el precio del convenio; con
                  precio 0, la cuenta queda activa sin pago.
                </p>
                {conVisibles.length === 0 ? (
                  <p className="suave">Ningún código coincide.</p>
                ) : (
                  <div
                    className="tabla-contenedor"
                    tabIndex={0}
                    role="region"
                    aria-label="Convenios con código"
                  >
                    <table className="tabla" aria-label="Convenios con código">
                      <thead>
                        <tr>
                          <th>Código</th>
                          <th>Plan</th>
                          <th>Precio</th>
                          <th>Vence</th>
                          <th>Usados</th>
                        </tr>
                      </thead>
                      <tbody>
                        {conVisibles.map((c) => (
                          <tr key={c.id} data-convenio={c.codigo}>
                            <th scope="row">{c.codigo}</th>
                            <td>{c.plan}</td>
                            <td>{montoTexto(c.precio_bs)}</td>
                            <td>{fechaLegible(c.vence)}</td>
                            <td data-usados="convenio">
                              Usados: {c.usados} de {c.cupos}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section aria-labelledby="t-instituciones">
                <h2 id="t-instituciones">Instituciones</h2>
                <div
                  className="tabla-contenedor"
                  tabIndex={0}
                  role="region"
                  aria-label="Instituciones"
                >
                  <table className="tabla" aria-label="Instituciones">
                    <thead>
                      <tr>
                        <th>Institución</th>
                      </tr>
                    </thead>
                    <tbody>
                      {instVisibles.map((i) => (
                        <tr key={i.id}>
                          <th scope="row">{i.nombre}</th>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <PanelLateral
                abierto={panel === "convenio"}
                titulo="Nuevo convenio con código"
                alCerrar={() => setPanel(null)}
              >
                <form
                  aria-label="Nuevo convenio con código"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    void enviar(
                      () =>
                        pedir("POST", "/admin/convenios", ConvenioCodigo, {
                          codigo: texto(d, "codigo").toUpperCase(),
                          plan_id: Number(texto(d, "plan_id")),
                          precio_bs: Number(texto(d, "precio_bs")),
                          cupos: Number(texto(d, "cupos")),
                          vence: texto(d, "vence"),
                        }),
                      "Convenio creado",
                      () => setPanel(null),
                    );
                  }}
                >
                  <label>
                    Código (letras, números o guion)
                    <input name="codigo" required pattern="[A-Za-z0-9\-]{4,32}" maxLength={32} />
                  </label>
                  <label>
                    Plan
                    <select name="plan_id" required>
                      {planes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Precio especial en Bs (0: sin pago)
                    <input name="precio_bs" type="number" min={0} step="0.01" required />
                  </label>
                  <label>
                    Cupos
                    <input name="cupos" type="number" min={1} required />
                  </label>
                  <label>
                    Vence
                    <input name="vence" type="date" required />
                  </label>
                  <Boton type="submit" icono={TicketPercent}>
                    Crear convenio
                  </Boton>
                </form>
              </PanelLateral>

              <PanelLateral
                abierto={panel === "suscripcion"}
                titulo="Nueva suscripción o convenio"
                alCerrar={() => setPanel(null)}
              >
                <form
                  aria-label="Nueva suscripción"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    const convenio = d.get("convenio") === "on";
                    void enviar(
                      () =>
                        pedir("POST", "/admin/suscripciones", Suscripcion, {
                          institucion_id: Number(d.get("institucion_id")),
                          plan_id: Number(d.get("plan_id")),
                          estado: texto(d, "estado"),
                          inicio: textoONulo(d, "inicio"),
                          fin: textoONulo(d, "fin"),
                          convenio,
                          condiciones: convenio ? textoONulo(d, "condiciones") : null,
                          limite_docentes: convenio ? numeroONulo(d, "limite_docentes") : null,
                          limite_estudiantes: convenio
                            ? numeroONulo(d, "limite_estudiantes")
                            : null,
                        }),
                      "Suscripción creada",
                      () => setPanel(null),
                    );
                  }}
                >
                  <label>
                    Institución
                    <select name="institucion_id" required>
                      {instituciones.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Plan
                    <select name="plan_id" required>
                      {planes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Estado
                    <select name="estado" defaultValue="activa">
                      {Object.entries(ESTADO_SUSCRIPCION).map(([v, n]) => (
                        <option key={v} value={v}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Inicio
                    <input name="inicio" type="date" />
                  </label>
                  <label>
                    Fin
                    <input name="fin" type="date" />
                  </label>
                  <label className="fila">
                    <input name="convenio" type="checkbox" /> Convenio especial (sus condiciones y
                    límites reemplazan a los del plan)
                  </label>
                  <label>
                    Condiciones del convenio
                    <textarea name="condiciones" rows={3} maxLength={1000} />
                  </label>
                  <label>
                    Límite de docentes del convenio (vacío: sin definir)
                    <input name="limite_docentes" type="number" min={1} />
                  </label>
                  <label>
                    Límite de estudiantes del convenio (vacío: sin definir)
                    <input name="limite_estudiantes" type="number" min={1} />
                  </label>
                  <Boton type="submit" icono={Plus}>
                    Crear suscripción
                  </Boton>
                </form>
              </PanelLateral>

              <PanelLateral
                abierto={panel === "institucion"}
                titulo="Nueva institución o docente independiente"
                alCerrar={() => setPanel(null)}
              >
                <form
                  aria-label="Nueva institución"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    void (async () => {
                      try {
                        const creada = await pedir(
                          "POST",
                          "/admin/instituciones",
                          InstitucionCreada,
                          {
                            nombre: texto(d, "nombre"),
                            independiente: d.get("independiente") === "on",
                            admin_usuario: texto(d, "admin_usuario"),
                            admin_nombre: texto(d, "admin_nombre"),
                            admin_email: textoONulo(d, "admin_email"),
                          },
                        );
                        setClave(creada);
                        setError(null);
                        setPanel(null);
                        await recargar();
                      } catch (err) {
                        setError(mensajeDe(err));
                      }
                    })();
                  }}
                >
                  <label>
                    Nombre de la institución
                    <input name="nombre" required maxLength={160} />
                  </label>
                  <label className="fila">
                    <input name="independiente" type="checkbox" /> Docente independiente (una
                    institución de un solo docente, que también la administra)
                  </label>
                  <label>
                    Usuario del administrador
                    <input name="admin_usuario" required pattern="[a-z0-9._\-]{3,64}" />
                  </label>
                  <label>
                    Nombre visible del administrador
                    <input name="admin_nombre" required maxLength={120} />
                  </label>
                  <label>
                    Correo (opcional)
                    <input name="admin_email" type="email" />
                  </label>
                  <Boton type="submit" icono={Building2}>
                    Crear institución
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

/** Cuentas registradas que esperan la verificación del pago (ADR-005). */
function CuentasPendientes() {
  const { carga, recargar } = useCarga(
    () => pedir("GET", "/admin/cuentas-pendientes", z.array(CuentaPendiente)),
    [],
  );
  const avisar = useAviso();
  return (
    <section aria-labelledby="t-cuentas">
      <h2 id="t-cuentas">Cuentas pendientes de pago</h2>
      <Cargado carga={carga}>
        {(cuentas) =>
          cuentas.length === 0 ? (
            <p className="suave" data-vacio="cuentas">
              No hay cuentas esperando la verificación del pago.
            </p>
          ) : (
            <div
              className="tabla-contenedor"
              tabIndex={0}
              role="region"
              aria-label="Cuentas pendientes de pago"
            >
              <table className="tabla" aria-label="Cuentas pendientes de pago">
                <thead>
                  <tr>
                    <th>Institución y plan</th>
                    <th>Contacto</th>
                    <th>Pago</th>
                    <th>
                      <span className="visualmente-oculto">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cuentas.map((c) => (
                    <tr key={c.suscripcion_id} data-cuenta={c.institucion}>
                      <th scope="row">
                        {c.institucion} · {c.plan}
                      </th>
                      <td>
                        {fechaLegible(c.creada_en)} · {c.nombre} ({c.usuario})
                        {c.correo && ` · ${c.correo}`}
                        {c.telefono && ` · ${c.telefono}`}
                      </td>
                      <td>
                        <div>
                          Monto: {montoTexto(c.monto_bs)}
                          {c.codigo_convenio && ` · convenio ${c.codigo_convenio}`}
                          {c.qr_generado ? " · QR generado" : " · sin QR"}
                        </div>
                      </td>
                      <td className="acciones">
                        <Boton
                          icono={BadgeCheck}
                          aria-label={`Activar el plan de ${c.institucion}`}
                          onClick={() =>
                            void pedir(
                              "POST",
                              `/admin/suscripciones/${c.suscripcion_id}/activar`,
                              Suscripcion,
                            ).then(() => {
                              avisar("Plan activado");
                              return recargar();
                            })
                          }
                        >
                          Activar plan
                        </Boton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Cargado>
    </section>
  );
}

export function Solicitudes() {
  const { carga, recargar } = useCarga(
    () => pedir("GET", "/admin/solicitudes-acceso", z.array(SolicitudAcceso)),
    [],
  );
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<"todas" | "nuevas" | "atendidas">("todas");
  return (
    <section className="pila-secciones">
      <PestanasGestion />
      <PaginaCabecera
        titulo="Solicitudes"
        detalle="Cuentas registradas que esperan la verificación del pago y pedidos de información enviados desde la página de inicio."
      />
      <CuentasPendientes />
      <section aria-labelledby="t-solicitudes">
        <h2 id="t-solicitudes">Solicitudes de acceso</h2>
        <Cargado carga={carga}>
          {(solicitudes) => {
            if (solicitudes.length === 0) {
              return (
                <EstadoVista tipo="vacio" titulo="Sin solicitudes" data-vacio="true">
                  <p>Cuando alguien pida información desde la página de inicio, aparecerá aquí.</p>
                </EstadoVista>
              );
            }
            const visibles = solicitudes.filter(
              (s) =>
                coincide(busqueda, s.nombre, s.institucion, s.correo, s.plan) &&
                (estado === "todas" || s.atendida === (estado === "atendidas")),
            );
            return (
              <>
                <BarraHerramientas>
                  <label>
                    Buscar persona, institución o correo
                    <input
                      type="search"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                    />
                  </label>
                  <label>
                    Estado
                    <select
                      value={estado}
                      onChange={(e) => setEstado(e.target.value as typeof estado)}
                    >
                      <option value="todas">Todas</option>
                      <option value="nuevas">Nuevas</option>
                      <option value="atendidas">Atendidas</option>
                    </select>
                  </label>
                </BarraHerramientas>
                <div
                  className="tabla-contenedor"
                  tabIndex={0}
                  role="region"
                  aria-label="Solicitudes"
                >
                  <table className="tabla" aria-label="Solicitudes">
                    <thead>
                      <tr>
                        <th>Persona e institución</th>
                        <th>Contacto</th>
                        <th>Plan</th>
                        <th>Mensaje</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibles.map((s) => (
                        <tr key={s.id} data-solicitud={s.id}>
                          <th scope="row">
                            {s.nombre} · {s.institucion}
                          </th>
                          <td>
                            {fechaLegible(s.creada_en)} · {s.correo}
                            {s.telefono && ` · ${s.telefono}`}
                          </td>
                          <td data-plan-solicitado>{s.plan ?? "sin elegir"}</td>
                          <td>{s.mensaje ?? "—"}</td>
                          <td className="acciones">
                            {s.atendida ? (
                              <Chip tono="correcto" icono={CircleCheck}>
                                Atendida
                              </Chip>
                            ) : (
                              <Boton
                                variante="secundario"
                                icono={CheckCheck}
                                onClick={() =>
                                  void pedir(
                                    "POST",
                                    `/admin/solicitudes-acceso/${s.id}/atender`,
                                    SolicitudAcceso,
                                  ).then(recargar)
                                }
                              >
                                Marcar como atendida
                              </Boton>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {visibles.length === 0 && (
                  <p className="suave">Ninguna solicitud coincide con la búsqueda.</p>
                )}
              </>
            );
          }}
        </Cargado>
      </section>
    </section>
  );
}
const usado = (n: number, limite: number | null) =>
  limite === null ? `${n} (límite: —)` : `${n} de ${limite}`;

/** Pago o renovación por QR con el banco (PAGOS_PROVEEDOR=baneco). */
function PagarDesdeMiPlan({
  institucionId,
  alPagar,
}: {
  institucionId: number;
  alPagar: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [confirmado, setConfirmado] = useState<string | null>(null);
  const avisar = useAviso();
  const alActivar = useCallback(
    (pago: MiPago | null) => {
      const fin = pago?.vence_plan ? ` hasta el ${fechaLegible(pago.vence_plan)}` : "";
      setConfirmado(`Pago confirmado: tu plan está activo${fin}.`);
      avisar("Pago confirmado");
      setAbierto(false);
      alPagar();
    },
    [avisar, alPagar],
  );
  return (
    <section className="pila-secciones" aria-labelledby="t-pagar">
      <h2 id="t-pagar">Pagar con QR</h2>
      {confirmado && (
        <p className="aviso" role="status">
          {confirmado}
        </p>
      )}
      {abierto ? (
        <PagoConQr base={`/instituciones/${institucionId}/pago`} automatico alActivar={alActivar} />
      ) : (
        <div>
          <Boton icono={QrCode} onClick={() => setAbierto(true)}>
            Pagar con QR
          </Boton>
        </div>
      )}
    </section>
  );
}

export function MiPlanPagina() {
  const { estado } = useSesion();
  const institucionId =
    estado.tipo === "activo"
      ? estado.usuario.membresias.find((m) => m.rol === "admin_inst")?.institucion_id
      : undefined;
  const { carga, recargar } = useCarga(
    () => pedir("GET", `/instituciones/${institucionId}/mi-plan`, MiPlan),
    [institucionId],
  );
  return (
    <section className="pila-secciones">
      <PaginaCabecera titulo="Mi plan" />
      <Cargado carga={carga}>
        {(d) => (
          <>
            <div className="tarjeta vidrio" data-mi-plan="true">
              <h2>{d.suscripcion ? d.suscripcion.plan : "Sin plan"}</h2>
              <dl className="datos">
                <dt>Institución</dt>
                <dd>{d.institucion}</dd>
                <dt>Estado</dt>
                <dd data-estado={d.suscripcion?.estado ?? "ninguna"}>
                  {d.suscripcion ? ESTADO_SUSCRIPCION[d.suscripcion.estado] : "Sin suscripción"}
                  {d.suscripcion?.convenio && " · convenio especial"}
                </dd>
                <dt>Vence</dt>
                <dd>{d.suscripcion?.fin ? fechaLegible(d.suscripcion.fin) : "—"}</dd>
                <dt>Docentes</dt>
                <dd data-usados="docentes">{usado(d.docentes, d.limite_docentes)}</dd>
                <dt>Estudiantes</dt>
                <dd data-usados="estudiantes">{usado(d.estudiantes, d.limite_estudiantes)}</dd>
              </dl>
              {d.suscripcion?.condiciones && (
                <p className="suave">Condiciones: {d.suscripcion.condiciones}</p>
              )}
            </div>
            {d.pago_qr ? (
              <PagarDesdeMiPlan institucionId={institucionId!} alPagar={recargar} />
            ) : (
              <EstadoVista tipo="vacio" titulo="Pago por QR en integración con el banco">
                <p>
                  Pronto podrás pagar tu plan con un código QR del Banco Económico desde esta
                  pantalla. Mientras tanto, la activación y la renovación las hace el
                  superadministrador.
                </p>
                <Boton icono={QrCode} disabled>
                  Pagar con QR
                </Boton>
              </EstadoVista>
            )}
          </>
        )}
      </Cargado>
    </section>
  );
}
