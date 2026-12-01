import { test, type Page } from "@playwright/test";
import { CLAVE_DEMO } from "./ayuda.ts";

/**
 * Capturas de la interfaz para docs/04-interfaz/capturas: no es una prueba, solo corre con
 * E2E_CAPTURAS=<carpeta> (por ejemplo, v3/antes o v3/despues).
 *   $env:E2E_CAPTURAS = "v3/despues"; pnpm e2e e2e/capturas.spec.ts
 */
const CARPETA = process.env.E2E_CAPTURAS;
const CSRF = { "x-skilltrack-csrf": "1" };

const TAMANOS = {
  celular: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  pc: { width: 1440, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
} as const;
const TEMAS = ["claro", "oscuro"] as const;

interface Pantalla {
  nombre: string;
  usuario: string | null;
  ruta: string;
  /** Solo la parte visible (para la navegación del celular); si no, la página completa. */
  visible?: boolean;
}

const PANTALLAS: Pantalla[] = [
  { nombre: "inicio-estudiante", usuario: "estudiante.demo", ruta: "/inicio" },
  { nombre: "inicio-docente", usuario: "docente.demo", ruta: "/inicio" },
  { nombre: "inicio-admin", usuario: "admin.demo", ruta: "/usuarios" },
  { nombre: "inicio-superadmin", usuario: "superadmin.demo", ruta: "/admin/planes" },
  { nombre: "navegacion-estudiante", usuario: "estudiante.demo", ruta: "/tareas", visible: true },
  { nombre: "navegacion-docente", usuario: "docente.demo", ruta: "/estudiantes", visible: true },
  { nombre: "formulario-solicitud", usuario: null, ruta: "/solicitar-acceso" },
  { nombre: "planes", usuario: null, ruta: "/planes" },
];

async function entrar(page: Page, usuario: string) {
  const r = await page.request.post("/api/auth/login", {
    data: { usuario, clave: CLAVE_DEMO },
    headers: CSRF,
  });
  if (r.status() !== 200) throw new Error(`No se pudo entrar como ${usuario}: ${r.status()}`);
}

test("PP-capturas-01: capturas de las pantallas, en celular y PC, en claro y oscuro", async ({
  browser,
}) => {
  test.skip(!CARPETA, "Solo con E2E_CAPTURAS=<carpeta>");
  test.setTimeout(15 * 60_000);
  for (const [tamano, vista] of Object.entries(TAMANOS)) {
    for (const tema of TEMAS) {
      for (const p of PANTALLAS) {
        if (p.visible && tamano === "pc") continue;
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
        if (p.usuario) await entrar(page, p.usuario);
        await page.goto(p.ruta);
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
});
