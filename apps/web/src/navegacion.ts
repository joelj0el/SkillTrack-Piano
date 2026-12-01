import type { UsuarioActual } from "@skilltrack/contracts";
import {
  BookOpen,
  Building2,
  ChartLine,
  ClipboardList,
  CreditCard,
  FlaskConical,
  GraduationCap,
  House,
  LayoutDashboard,
  Inbox,
  TableProperties,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { roles, rutaInicial } from "./sesion.tsx";

/**
 * Navegación del diseño v3 (ADR-006): destinos de cada rol, pestañas del celular y la pantalla a
 * la que vuelve cada pantalla secundaria. Sin interfaz: App.tsx la dibuja.
 */
export interface Destino {
  a: string;
  /** Nombre completo (menú lateral y nombre accesible). */
  texto: string;
  /** Etiqueta de la pestaña del celular; siempre contenida en `texto`. */
  corto: string;
  icono: LucideIcon;
}

export interface Miga {
  a: string;
  texto: string;
}

const PERFIL: Destino = { a: "/perfil", texto: "Perfil", corto: "Perfil", icono: UserRound };

/** Destinos del menú, en orden; el perfil siempre al final. */
export function destinosDe(usuario: UsuarioActual): Destino[] {
  const r = roles(usuario);
  const conInicio = r.has("estudiante") || r.has("docente");
  const lista: (Destino | false)[] = [
    conInicio && { a: "/inicio", texto: "Inicio", corto: "Inicio", icono: House },
    r.has("estudiante") && {
      a: "/tareas",
      texto: "Mis tareas",
      corto: "Tareas",
      icono: ClipboardList,
    },
    r.has("docente") && {
      a: "/estudiantes",
      texto: "Mis estudiantes",
      corto: "Estudiantes",
      icono: GraduationCap,
    },
    r.has("docente") && {
      a: "/mi-grupo",
      texto: "Mi grupo",
      corto: "Grupo",
      icono: TableProperties,
    },
    conInicio && { a: "/catalogo", texto: "Ejercicios", corto: "Ejercicios", icono: BookOpen },
    r.has("estudiante") && {
      a: "/mi-progreso",
      texto: "Mi progreso",
      corto: "Progreso",
      icono: ChartLine,
    },
    r.has("admin_inst") && {
      a: "/usuarios",
      texto: "Usuarios",
      corto: "Usuarios",
      icono: UsersRound,
    },
    r.has("admin_inst") && { a: "/mi-plan", texto: "Mi plan", corto: "Plan", icono: CreditCard },
    usuario.superadmin && {
      a: "/admin",
      texto: conInicio ? "Administración" : "Inicio",
      corto: conInicio ? "Administración" : "Inicio",
      icono: LayoutDashboard,
    },
    usuario.superadmin && {
      a: "/admin/planes",
      texto: "Planes y convenios",
      corto: "Planes",
      icono: Building2,
    },
    usuario.superadmin && {
      a: "/admin/solicitudes",
      texto: "Solicitudes",
      corto: "Solicitudes",
      icono: Inbox,
    },
    r.has("investigador") && {
      a: "/investigacion",
      texto: "Investigación",
      corto: "Investigación",
      icono: FlaskConical,
    },
    PERFIL,
  ];
  return lista.filter((d): d is Destino => Boolean(d));
}

/** Pestañas del celular: hasta 4 destinos; el resto y el perfil van a «Más». */
export const MAXIMO_PESTANAS = 4;

export function pestanasDe(destinos: Destino[]): { visibles: Destino[]; mas: Destino[] } {
  const sinPerfil = destinos.filter((d) => d !== PERFIL && d.a !== PERFIL.a);
  return {
    visibles: sinPerfil.slice(0, MAXIMO_PESTANAS),
    mas: [...sinPerfil.slice(MAXIMO_PESTANAS), PERFIL],
  };
}

/** Inicio de cada rol (al que lleva el logo); sin sesión, la página pública. */
export function inicioDe(usuario: UsuarioActual | null): Miga {
  if (!usuario) return { a: "/", texto: "Inicio" };
  const a = rutaInicial(usuario);
  return { a, texto: destinosDe(usuario).find((d) => d.a === a)?.texto ?? "Inicio" };
}

/** Pantallas secundarias: a qué pantalla vuelven y cómo se llaman en las migas. */
const SECUNDARIAS: { patron: RegExp; padre: Miga; actual: string }[] = [
  { patron: /^\/tareas\/[^/]+$/, padre: { a: "/tareas", texto: "Mis tareas" }, actual: "Tarea" },
  {
    patron: /^\/catalogo\/[^/]+$/,
    padre: { a: "/catalogo", texto: "Ejercicios" },
    actual: "Ejercicio",
  },
  {
    patron: /^\/estudiantes\/[^/]+$/,
    padre: { a: "/estudiantes", texto: "Mis estudiantes" },
    actual: "Ficha del estudiante",
  },
  {
    patron: /^\/microfono$/,
    padre: { a: "/perfil", texto: "Perfil" },
    actual: "Prueba de micrófono",
  },
  {
    patron: /^\/cambiar-clave$/,
    padre: { a: "/perfil", texto: "Perfil" },
    actual: "Cambiar contraseña",
  },
  { patron: /^\/entrar$/, padre: { a: "/", texto: "Inicio" }, actual: "Iniciar sesión" },
  {
    patron: /^\/solicitar-acceso$/,
    padre: { a: "/", texto: "Inicio" },
    actual: "Solicitar acceso",
  },
  { patron: /^\/planes$/, padre: { a: "/", texto: "Inicio" }, actual: "Planes" },
  { patron: /^\/registro$/, padre: { a: "/planes", texto: "Planes" }, actual: "Registro" },
  {
    patron: /^\/terminos$/,
    padre: { a: "/registro", texto: "Registro" },
    actual: "Términos y condiciones",
  },
  {
    patron: /^\/privacidad$/,
    padre: { a: "/registro", texto: "Registro" },
    actual: "Política de privacidad",
  },
];

export interface Ruta {
  padre: Miga;
  migas: Miga[];
  actual: string;
}

/** «← Volver» y migas de una pantalla secundaria; null en las principales. */
export function rutaDe(pathname: string, inicio: Miga): Ruta | null {
  const s = SECUNDARIAS.find((x) => x.patron.test(pathname));
  if (!s) return null;
  // El inicio público ("/") equivale al inicio del rol cuando hay sesión.
  const padre = s.padre.a === "/" ? inicio : s.padre;
  const migas = padre.a === inicio.a ? [inicio] : [inicio, padre];
  return { padre, migas, actual: s.actual };
}
