import type { Rol } from "@skilltrack/contracts";
import {
  ArrowLeft,
  Ellipsis,
  LogIn,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
} from "lucide-react";
import { Suspense, lazy, useLayoutEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Link, NavLink, Navigate, Route, Routes, useLocation, type Location } from "react-router";
import { SinConexion } from "./componentes.tsx";
import { Usuarios } from "./paginas/admin.tsx";
import { DetalleEjercicio, Catalogo } from "./paginas/catalogo.tsx";
import { DetalleEstudiante, MisEstudiantes } from "./paginas/docente.tsx";
import { CambiarClave, Entrar, Perfil } from "./paginas/entrada.tsx";
import { PrimerIngreso } from "./paginas/asistente.tsx";
import { PaginaPrivacidad, PaginaTerminos } from "./paginas/legal.tsx";
import { PantallaPago } from "./paginas/pago.tsx";
import { PaginaRegistro } from "./paginas/registro.tsx";
import { PanelDocente, PanelEstudiante } from "./paginas/panel.tsx";
import { BotonPlanes, PaginaPlanes } from "./paginas/planes.tsx";
import {
  GestionConvenios,
  GestionPlanes,
  MiPlanPagina,
  Solicitudes,
  TableroSuperadmin,
} from "./paginas/gestion.tsx";
import { PaginaSolicitarAcceso } from "./paginas/solicitud.tsx";
import { InicioPublico } from "./paginas/publica.tsx";
import { DetalleTarea, MisTareas } from "./paginas/estudiante.tsx";
import { ModoInvestigacion } from "./paginas/investigacion.tsx";
import { PaginaMiGrupo, PaginaMiProgreso } from "./paginas/tableros.tsx";
import { destinosDe, inicioDe, pestanasDe, rutaDe, type Destino } from "./navegacion.ts";
import { NOMBRE_ROL, roles, rutaInicial, useSesion } from "./sesion.tsx";
import { aplicarTema, temaGuardado, type Tema } from "./tema.ts";
import { Boton, Dialogo, EnlaceBoton, Esqueleto, ProveedorAvisos } from "./ui/base.tsx";
import { LogoTeclas } from "./ui/ilustraciones.tsx";

const Diseno = lazy(() => import("./paginas/diseno.tsx").then((m) => ({ default: m.Diseno })));
const VistaEjemplo = lazy(() =>
  import("./paginas/diseno.tsx").then((m) => ({ default: m.VistaEjemplo })),
);
const PaginaMicrofono = lazy(() =>
  import("./captura/PaginaPractica.tsx").then((m) => ({ default: m.PaginaMicrofono })),
);
// El detector de la mano (MediaPipe) solo se descarga al abrir la práctica.
const PaginaPractica = lazy(() =>
  import("./captura/PaginaPractica.tsx").then((m) => ({ default: m.PaginaPractica })),
);

function Protegida({ rol, children }: { rol?: Rol | "superadmin"; children: ReactNode }) {
  const { estado } = useSesion();
  const ubicacion = useLocation();
  if (estado.tipo === "cargando") return <Esqueleto />;
  if (estado.tipo === "sin-conexion") return <SinConexion />;
  if (estado.tipo === "anonimo") return <Navigate to="/entrar" state={{ desde: ubicacion }} />;
  // Con clave temporal no se accede a ninguna otra pantalla (PA-HU01-02).
  if (estado.usuario.clave_temporal) return <Navigate to="/cambiar-clave" />;
  // Cuenta pendiente de pago: solo la pantalla de pago (ADR-005).
  if (estado.usuario.pago_pendiente) return <Navigate to="/pago" />;
  const permitido =
    !rol || (rol === "superadmin" ? estado.usuario.superadmin : roles(estado.usuario).has(rol));
  if (!permitido) return <Navigate to={rutaInicial(estado.usuario)} />;
  return <>{children}</>;
}

/** Pantalla de pago: solo para una cuenta con el plan pendiente de pago. */
function RutaPago() {
  const { estado } = useSesion();
  const ubicacion = useLocation();
  if (estado.tipo === "cargando") return <Esqueleto />;
  if (estado.tipo === "sin-conexion") return <SinConexion />;
  if (estado.tipo === "anonimo") return <Navigate to="/entrar" state={{ desde: ubicacion }} />;
  if (!estado.usuario.pago_pendiente) return <Navigate to={rutaInicial(estado.usuario)} replace />;
  return <PantallaPago />;
}

/** Con sesión y la app habilitada (sin clave temporal ni pago pendiente). */
const habilitada = (estado: ReturnType<typeof useSesion>["estado"]) =>
  estado.tipo === "activo" && !estado.usuario.clave_temporal && !estado.usuario.pago_pendiente;

/** La app instalada (PWA) abre directamente la entrada; en el navegador, la página pública. */
function instalada(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches ?? false;
}

function Inicio() {
  const { estado } = useSesion();
  if (estado.tipo === "activo") return <Navigate to={rutaInicial(estado.usuario)} replace />;
  if (estado.tipo === "anonimo") {
    return instalada() ? <Navigate to="/entrar" replace /> : <InicioPublico />;
  }
  if (estado.tipo === "sin-conexion") return <SinConexion />;
  return <Esqueleto />;
}

/** Panel de inicio: el del docente si lo es; si no, el del estudiante. */
function PanelDelRol() {
  const { estado } = useSesion();
  if (estado.tipo !== "activo") return null;
  const r = roles(estado.usuario);
  if (r.has("docente")) return <PanelDocente />;
  if (r.has("estudiante")) return <PanelEstudiante />;
  return <Navigate to={rutaInicial(estado.usuario)} replace />;
}

function BotonTema() {
  const [tema, setTema] = useState<Tema>(temaGuardado);
  const otro: Tema = tema === "claro" ? "oscuro" : "claro";
  return (
    <Boton
      variante="secundario"
      className="solo-icono-celular"
      icono={tema === "claro" ? Moon : Sun}
      aria-label={`Cambiar a tema ${otro}`}
      onClick={() => {
        aplicarTema(otro);
        setTema(otro);
      }}
    >
      <span>{tema === "claro" ? "Oscuro" : "Claro"}</span>
    </Boton>
  );
}

/** Logo (pianito y nombre): lleva al inicio del rol, o a la página pública sin sesión. */
function Marca() {
  const { estado } = useSesion();
  const inicio = inicioDe(habilitada(estado) && estado.tipo === "activo" ? estado.usuario : null);
  return (
    <Link to={inicio.a} className="marca" aria-label={`SkillTrack-Piano: ir a ${inicio.texto}`}>
      <LogoTeclas />
      <span className="marca-texto">SkillTrack-Piano</span>
    </Link>
  );
}

const CLAVE_MENU = "skilltrack.menu";

/** Preferencia del menú lateral (recogido o abierto), recordada en este navegador. */
function useMenuRecogido(): [boolean, () => void] {
  const [recogido, setRecogido] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_MENU) === "recogido";
    } catch {
      return false;
    }
  });
  const alternar = () =>
    setRecogido((r) => {
      try {
        localStorage.setItem(CLAVE_MENU, r ? "abierto" : "recogido");
      } catch {
        // Sin almacenamiento disponible: la preferencia dura hasta recargar.
      }
      return !r;
    });
  return [recogido, alternar];
}

/**
 * Barra superior compacta (56 px): el logo, el cambio de tema y la salida (en el celular, solo
 * íconos). En la página de inicio pública, "Iniciar sesión" y "Empezar ahora" (abre los planes).
 */
function Barra() {
  const { estado, salir } = useSesion();
  const { pathname } = useLocation();
  const activo = habilitada(estado);
  return (
    <header className="barra">
      <div className="barra-fila">
        <Marca />
        <div className="barra-acciones">
          {estado.tipo === "anonimo" && pathname === "/" && (
            <>
              <EnlaceBoton to="/entrar" variante="secundario" icono={LogIn}>
                <span>Iniciar sesión</span>
              </EnlaceBoton>
              <BotonPlanes variante="primario" texto="Empezar ahora" />
            </>
          )}
          <BotonTema />
          {activo && (
            <Boton
              variante="secundario"
              className="solo-icono-celular"
              icono={LogOut}
              aria-label="Salir"
              onClick={() => void salir()}
            >
              <span>Salir</span>
            </Boton>
          )}
        </div>
      </div>
    </header>
  );
}

function EnlaceDestino({ destino, corto = false }: { destino: Destino; corto?: boolean }) {
  const { a, icono: Icono, texto } = destino;
  return (
    <NavLink to={a} end={a === "/inicio" || a === "/admin"} aria-label={corto ? texto : undefined}>
      <Icono aria-hidden="true" />
      <span>{corto ? destino.corto : texto}</span>
    </NavLink>
  );
}

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

/**
 * Menú lateral del escritorio (azul marino): la marca arriba, los destinos del rol y la persona
 * con su rol abajo. En el celular lo reemplazan las pestañas inferiores.
 */
function Navegacion({ recogido, alternar }: { recogido: boolean; alternar: () => void }) {
  const { estado } = useSesion();
  if (estado.tipo !== "activo" || !habilitada(estado)) return null;
  const rol = [
    ...(estado.usuario.superadmin ? ["Superadministración"] : []),
    ...[...roles(estado.usuario)].map((x) => NOMBRE_ROL[x]),
  ].join(" · ");
  return (
    <aside className="lateral">
      <div className="lateral-cabecera">
        <Marca />
        <button
          type="button"
          className="secundario lateral-recoger"
          aria-expanded={!recogido}
          aria-label={recogido ? "Expandir el menú" : "Contraer el menú"}
          onClick={alternar}
        >
          {recogido ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
        </button>
      </div>
      <nav className="navegacion" aria-label="Principal">
        {destinosDe(estado.usuario).map((d) => (
          <EnlaceDestino key={d.a} destino={d} />
        ))}
      </nav>
      <div className="lateral-persona">
        <span className="avatar" aria-hidden="true">
          {iniciales(estado.usuario.nombre_visible)}
        </span>
        <span className="lateral-datos">
          <span className="lateral-nombre">{estado.usuario.nombre_visible}</span>
          <span className="lateral-rol">{rol}</span>
        </span>
      </div>
    </aside>
  );
}

/** Celular: barra inferior con hasta 4 destinos del rol y «Más» (el resto y el perfil). */
function Pestanas() {
  const { estado } = useSesion();
  const { pathname } = useLocation();
  const [abierto, setAbierto] = useState(false);
  if (estado.tipo !== "activo" || !habilitada(estado)) return null;
  const { visibles, mas } = pestanasDe(destinosDe(estado.usuario));
  const enMas = mas.some((d) => pathname === d.a || pathname.startsWith(`${d.a}/`));
  return (
    <>
      <nav className="pestanas" aria-label="Principal">
        {visibles.map((d) => (
          <EnlaceDestino key={d.a} destino={d} corto />
        ))}
        <button
          type="button"
          className="pestana-mas"
          aria-haspopup="dialog"
          aria-expanded={abierto}
          aria-current={enMas ? "page" : undefined}
          onClick={() => setAbierto(true)}
        >
          <Ellipsis aria-hidden="true" />
          <span>Más</span>
        </button>
      </nav>
      <Dialogo
        abierto={abierto}
        titulo="Más"
        alCerrar={() => setAbierto(false)}
        className="dialogo-mas"
        acciones={
          <Boton variante="secundario" onClick={() => setAbierto(false)}>
            Cerrar
          </Boton>
        }
      >
        <nav className="navegacion-mas" aria-label="Más opciones">
          {mas.map((d) => (
            <NavLink key={d.a} to={d.a} onClick={() => setAbierto(false)}>
              <d.icono aria-hidden="true" />
              <span>{d.texto}</span>
            </NavLink>
          ))}
        </nav>
      </Dialogo>
    </>
  );
}

/** Pantallas secundarias: «← Volver» a la pantalla padre y, en PC, las migas de pan. */
function RutaSecundaria() {
  const { estado } = useSesion();
  const { pathname } = useLocation();
  // Con la clave temporal o el pago pendiente no hay a dónde volver: esa pantalla es obligatoria.
  if (estado.tipo === "activo" && !habilitada(estado)) return null;
  const inicio = inicioDe(estado.tipo === "activo" ? estado.usuario : null);
  const ruta = rutaDe(pathname, inicio);
  if (!ruta) return null;
  return (
    <div className="ruta">
      <EnlaceBoton
        to={ruta.padre.a}
        variante="texto"
        icono={ArrowLeft}
        className="volver"
        aria-label={`Volver a ${ruta.padre.texto}`}
      >
        Volver
      </EnlaceBoton>
      <nav className="migas" aria-label="Migas de pan">
        <ol>
          {ruta.migas.map((m) => (
            <li key={m.a}>
              <Link to={m.a}>{m.texto}</Link>
            </li>
          ))}
          <li aria-current="page">{ruta.actual}</li>
        </ol>
      </nav>
    </div>
  );
}
/** Retiene la pantalla anterior hasta que el navegador la captura para la transición. */
function useUbicacionConTransicion(): Location {
  const ubicacion = useLocation();
  const [mostrada, setMostrada] = useState(ubicacion);
  useLayoutEffect(() => {
    if (ubicacion.key === mostrada.key) return;
    const sinMovimiento = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || sinMovimiento) {
      setMostrada(ubicacion);
      return;
    }
    document.startViewTransition(() => flushSync(() => setMostrada(ubicacion)));
  }, [ubicacion, mostrada]);
  return mostrada;
}

export function App() {
  const { estado } = useSesion();
  const mostrada = useUbicacionConTransicion();
  const conNavegacion = habilitada(estado);
  const [recogido, alternar] = useMenuRecogido();
  const clases = ["aplicacion", conNavegacion && "con-navegacion", recogido && "menu-recogido"];
  const estudiante = estado.tipo === "activo" && roles(estado.usuario).has("estudiante");
  return (
    <ProveedorAvisos>
      <div className={clases.filter(Boolean).join(" ")} data-estudiante={estudiante || undefined}>
        <Navegacion recogido={recogido} alternar={alternar} />
        <Barra />
        <main className="contenedor">
          <RutaSecundaria />
          <Routes location={mostrada}>
            <Route
              path="/mi-progreso"
              element={
                <Protegida rol="estudiante">
                  <PaginaMiProgreso />
                </Protegida>
              }
            />
            <Route
              path="/mi-grupo"
              element={
                <Protegida rol="docente">
                  <PaginaMiGrupo />
                </Protegida>
              }
            />
            <Route
              path="/design"
              element={
                <Suspense fallback={<Esqueleto />}>
                  <Diseno />
                </Suspense>
              }
            />
            <Route
              path="/design/vista/:nombre"
              element={
                <Suspense fallback={<Esqueleto />}>
                  <VistaEjemplo />
                </Suspense>
              }
            />
            <Route path="/" element={<Inicio />} />
            <Route
              path="/inicio"
              element={
                <Protegida>
                  <PanelDelRol />
                </Protegida>
              }
            />
            <Route
              path="/perfil"
              element={
                <Protegida>
                  <Perfil />
                </Protegida>
              }
            />
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/planes" element={<PaginaPlanes />} />
            <Route path="/solicitar-acceso" element={<PaginaSolicitarAcceso />} />
            <Route path="/registro" element={<PaginaRegistro />} />
            <Route path="/terminos" element={<PaginaTerminos />} />
            <Route path="/privacidad" element={<PaginaPrivacidad />} />
            <Route path="/pago" element={<RutaPago />} />
            <Route
              path="/mi-plan"
              element={
                <Protegida rol="admin_inst">
                  <MiPlanPagina />
                </Protegida>
              }
            />
            <Route
              path="/admin"
              element={
                <Protegida rol="superadmin">
                  <TableroSuperadmin />
                </Protegida>
              }
            />
            <Route
              path="/admin/planes"
              element={
                <Protegida rol="superadmin">
                  <GestionPlanes />
                </Protegida>
              }
            />
            <Route
              path="/admin/convenios"
              element={
                <Protegida rol="superadmin">
                  <GestionConvenios />
                </Protegida>
              }
            />
            <Route
              path="/admin/solicitudes"
              element={
                <Protegida rol="superadmin">
                  <Solicitudes />
                </Protegida>
              }
            />
            <Route path="/cambiar-clave" element={<CambiarClave />} />
            <Route
              path="/tareas"
              element={
                <Protegida rol="estudiante">
                  <MisTareas />
                </Protegida>
              }
            />
            <Route
              path="/tareas/:id"
              element={
                <Protegida>
                  <DetalleTarea />
                </Protegida>
              }
            />
            <Route
              path="/catalogo"
              element={
                <Protegida>
                  <Catalogo />
                </Protegida>
              }
            />
            <Route
              path="/microfono"
              element={
                <Protegida rol="estudiante">
                  <Suspense fallback={<Esqueleto />}>
                    <PaginaMicrofono />
                  </Suspense>
                </Protegida>
              }
            />
            <Route
              path="/practicar/:tareaId"
              element={
                <Protegida rol="estudiante">
                  <Suspense fallback={<Esqueleto />}>
                    <PaginaPractica />
                  </Suspense>
                </Protegida>
              }
            />
            <Route
              path="/practicar"
              element={
                <Protegida rol="estudiante">
                  <Suspense fallback={<Esqueleto />}>
                    <PaginaPractica />
                  </Suspense>
                </Protegida>
              }
            />
            <Route
              path="/catalogo/:codigo"
              element={
                <Protegida>
                  <DetalleEjercicio />
                </Protegida>
              }
            />
            <Route
              path="/estudiantes"
              element={
                <Protegida rol="docente">
                  <MisEstudiantes />
                </Protegida>
              }
            />
            <Route
              path="/estudiantes/:id"
              element={
                <Protegida>
                  <DetalleEstudiante />
                </Protegida>
              }
            />
            <Route
              path="/usuarios"
              element={
                <Protegida rol="admin_inst">
                  <PrimerIngreso>
                    <Usuarios />
                  </PrimerIngreso>
                </Protegida>
              }
            />
            <Route
              path="/investigacion"
              element={
                <Protegida rol="investigador">
                  <ModoInvestigacion />
                </Protegida>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Pestanas />
      </div>
    </ProveedorAvisos>
  );
}
