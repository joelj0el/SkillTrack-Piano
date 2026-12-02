import { request, test, type Page } from "@playwright/test";
import { CLAVE_DEMO, unico } from "./ayuda.ts";

/**
 * Capturas de la interfaz para docs/04-interfaz/capturas: no es una prueba, solo corre con
 * E2E_CAPTURAS=<carpeta> (por ejemplo, v3/antes o v3/despues). Con E2E_CAPTURAS_ETAPA=1 se
 * omiten las pantallas de la etapa 2 (la comparación «antes» de la etapa 1).
 *   $env:E2E_CAPTURAS = "v3/despues"; pnpm e2e e2e/capturas.spec.ts
 * Datos SINTÉTICOS: la pantalla de pago usa una cuenta pendiente creada por la captura.
 */
const CARPETA = process.env.E2E_CAPTURAS;
const SOLO_ETAPA_1 = process.env.E2E_CAPTURAS_ETAPA === "1";
const BASE = process.env.E2E_URL ?? "https://localhost";
const CSRF = { "x-skilltrack-csrf": "1" };
const CLAVE_PAGO = "clave-compradora-1";

const TAMANOS = {
  celular: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  pc: { width: 1440, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
} as const;
const TEMAS = ["claro", "oscuro"] as const;

interface Pantalla {
  nombre: string;
  /** Usuario de la demostración (clave de la semilla) o, con `clave`, uno propio. */
  usuario: string | null;
  clave?: string;
  ruta: string | ((page: Page) => Promise<string>);
  /** Solo la parte visible (para la navegación del celular); si no, la página completa. */
  visible?: boolean;
  etapa?: 2;
}

async function primera(page: Page, api: string, prefijo: string): Promise<string> {
  const lista = (await (await page.request.get(api)).json()) as { id: number }[];
  return `${prefijo}/${lista[0]!.id}`;
}

function pantallas(cuentaPago: string | null): Pantalla[] {
  return [
    { nombre: "inicio-estudiante", usuario: "estudiante.demo", ruta: "/inicio" },
    { nombre: "inicio-docente", usuario: "docente.demo", ruta: "/inicio" },
    { nombre: "inicio-admin", usuario: "admin.demo", ruta: "/usuarios" },
    { nombre: "inicio-superadmin", usuario: "superadmin.demo", ruta: "/" },
    { nombre: "navegacion-estudiante", usuario: "estudiante.demo", ruta: "/tareas", visible: true },
    { nombre: "navegacion-docente", usuario: "docente.demo", ruta: "/estudiantes", visible: true },
    { nombre: "formulario-solicitud", usuario: null, ruta: "/solicitar-acceso" },
    { nombre: "planes", usuario: null, ruta: "/planes" },
    // Etapa 2: pantallas.
    { nombre: "mi-grupo", usuario: "docente.demo", ruta: "/mi-grupo", etapa: 2 },
    {
      nombre: "ficha-estudiante",
      usuario: "docente.demo",
      ruta: (page) => primera(page, "/api/mis-estudiantes", "/estudiantes"),
      etapa: 2,
    },
    { nombre: "mi-progreso", usuario: "estudiante.demo", ruta: "/mi-progreso", etapa: 2 },
    { nombre: "tareas", usuario: "estudiante.demo", ruta: "/tareas", etapa: 2 },
    {
      nombre: "tarea",
      usuario: "estudiante.demo",
      ruta: (page) => primera(page, "/api/mis-tareas", "/tareas"),
      etapa: 2,
    },
    { nombre: "gestion-planes", usuario: "superadmin.demo", ruta: "/admin/planes", etapa: 2 },
    { nombre: "gestion-convenios", usuario: "superadmin.demo", ruta: "/admin/convenios", etapa: 2 },
    {
      nombre: "gestion-solicitudes",
      usuario: "superadmin.demo",
      ruta: "/admin/solicitudes",
      etapa: 2,
    },
    ...(cuentaPago
      ? [
          {
            nombre: "pago-qr",
            usuario: cuentaPago,
            clave: CLAVE_PAGO,
            ruta: "/pago",
            etapa: 2 as const,
          },
        ]
      : []),
  ];
}

/** Cuenta pendiente de pago con un plan de precio sintético (se desactiva al terminar). */
async function cuentaPendiente(): Promise<{ usuario: string; retirar: () => Promise<void> }> {
  const api = await request.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
  await api.post("/api/auth/login", {
    data: { usuario: "superadmin.demo", clave: CLAVE_DEMO },
    headers: CSRF,
  });
  const plan = (await (
    await api.post("/api/admin/planes", {
      headers: CSRF,
      data: {
        nombre: unico("Plan captura").slice(0, 40),
        descripcion: "Plan sintético de las capturas",
        beneficios: ["Un beneficio"],
        precio_bs: 75,
        periodo: "mensual",
        limite_docentes: null,
        limite_estudiantes: null,
        destacado: false,
        activo: true,
      },
    })
  ).json()) as { id: number };
  const usuario = unico("captura");
  const otra = await request.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
  await otra.post("/api/registro", {
    headers: CSRF,
    data: {
      tipo: "independiente",
      nombre: "Persona compradora",
      correo: `${usuario}@ejemplo.org`,
      telefono: "+591 70000000",
      usuario,
      clave: CLAVE_PAGO,
      institucion: "Clases de piano de la captura",
      plan_id: plan.id,
      codigo_convenio: null,
      acepta_terminos: true,
    },
  });
  return {
    usuario,
    retirar: async () => {
      await api.patch(`/api/admin/planes/${plan.id}`, { headers: CSRF, data: { activo: false } });
    },
  };
}

async function entrar(page: Page, usuario: string, clave = CLAVE_DEMO) {
  const r = await page.request.post("/api/auth/login", { data: { usuario, clave }, headers: CSRF });
  if (r.status() !== 200) throw new Error(`No se pudo entrar como ${usuario}: ${r.status()}`);
}

test("PP-capturas-01: capturas de las pantallas, en celular y PC, en claro y oscuro", async ({
  browser,
}) => {
  test.skip(!CARPETA, "Solo con E2E_CAPTURAS=<carpeta>");
  test.setTimeout(30 * 60_000);
  const pago = SOLO_ETAPA_1 ? null : await cuentaPendiente();
  try {
    for (const [tamano, vista] of Object.entries(TAMANOS)) {
      for (const tema of TEMAS) {
        for (const p of pantallas(pago?.usuario ?? null)) {
          if (p.visible && tamano === "pc") continue;
          if (p.etapa === 2 && SOLO_ETAPA_1) continue;
          const contexto = await browser.newContext({
            viewport: { width: vista.width, height: vista.height },
            isMobile: vista.isMobile,
            hasTouch: vista.hasTouch,
            deviceScaleFactor: vista.deviceScaleFactor,
            ignoreHTTPSErrors: true,
            locale: "es-BO",
            timezoneId: "America/La_Paz",
            reducedMotion: "reduce",
          });
          await contexto.addInitScript((t) => localStorage.setItem("skilltrack.tema", t), tema);
          const page = await contexto.newPage();
          if (p.usuario) await entrar(page, p.usuario, p.clave);
          await page.goto(typeof p.ruta === "string" ? p.ruta : await p.ruta(page));
          await page.waitForLoadState("networkidle");
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({
            path: `docs/04-interfaz/capturas/${CARPETA}/${p.nombre}-${tamano}-${tema}.png`,
            fullPage: !p.visible,
            animations: "disabled",
          });
          await contexto.close();
        }
      }
    }
  } finally {
    await pago?.retirar();
  }
});
