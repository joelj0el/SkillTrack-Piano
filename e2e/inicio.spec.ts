import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { CLAVE_DEMO } from "./ayuda.ts";

async function entrarComo(page: Page, usuario: string) {
  const r = await page.request.post("/api/auth/login", {
    data: { usuario, clave: CLAVE_DEMO },
    headers: { "x-skilltrack-csrf": "1" },
  });
  expect(r.status()).toBe(200);
}

async function sinErroresGraves(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const graves = violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

test("PU-inicio-01: el estudiante ve su próxima tarea, su avance semanal y su último intento", async ({
  page,
}) => {
  await entrarComo(page, "estudiante.demo");
  await page.goto("/inicio");
  const resumen = page.getByRole("region", { name: "Resumen" });
  await expect(resumen).toContainText("Próxima tarea");
  await expect(resumen).toContainText("Avance semanal");
  await expect(page.getByRole("heading", { level: 2, name: "Tu último intento" })).toBeVisible();
  await sinErroresGraves(page);
});

test("PU-inicio-02: el docente ve el resumen del grupo y quiénes necesitan atención, con su motivo", async ({
  page,
}) => {
  await entrarComo(page, "docente.demo");
  await page.goto("/inicio");
  await expect(page.getByRole("region", { name: "Resumen" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Necesitan atención" })).toBeVisible();
  // O hay una lista con el motivo de cada estudiante, o un mensaje que lo explica.
  await expect(
    page
      .getByRole("list", { name: "Necesitan atención" })
      .or(page.locator("[data-atencion=ninguno]")),
  ).toBeVisible();
  await sinErroresGraves(page);
});

test("PU-inicio-03: el administrador ve docentes, estudiantes, quiénes no tienen docente y las asignaciones", async ({
  page,
}) => {
  await entrarComo(page, "admin.demo");
  await page.goto("/usuarios");
  for (const indicador of ["docentes", "estudiantes", "sin-docente", "asignaciones"]) {
    await expect(page.locator(`[data-indicador=${indicador}]`)).toBeVisible();
  }
});

test("PU-inicio-04: el superadministrador llega a su tablero con cuatro indicadores y accesos rápidos", async ({
  page,
}) => {
  await entrarComo(page, "superadmin.demo");
  await page.goto("/");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
  for (const indicador of ["cuentas", "suscripciones", "solicitudes", "pagos"]) {
    await expect(page.locator(`[data-indicador=${indicador}]`)).toBeVisible();
  }
  await expect(page.locator("[data-indicador=pagos]")).toContainText(/Bs/);
  await page.getByRole("link", { name: "Verificar pagos pendientes" }).click();
  await expect(page).toHaveURL(/\/admin\/solicitudes$/);
  await page.goto("/admin");
  await sinErroresGraves(page);
});

test("PU-inicio-05: la gestión del superadministrador va en pestañas, con tablas a lo ancho y altas en un panel lateral", async ({
  page,
}) => {
  await entrarComo(page, "superadmin.demo");
  for (const [ruta, titulo, tabla] of [
    ["/admin/planes", "Planes", "Planes"],
    ["/admin/convenios", "Convenios", "Suscripciones"],
    ["/admin/solicitudes", "Solicitudes", "Solicitudes"],
  ] as const) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
    const pestanas = page.getByRole("navigation", { name: "Secciones de gestión" });
    await expect(pestanas.getByRole("link", { name: titulo })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const caja = (await page.getByRole("table", { name: tabla }).boundingBox())!;
    expect(caja.width).toBeGreaterThan(900);
    await sinErroresGraves(page);
  }
  // «Nuevo convenio» arriba a la derecha abre un panel lateral pegado al borde derecho.
  await page.goto("/admin/convenios");
  await page.getByRole("button", { name: "Nuevo convenio" }).click();
  const panel = page.getByRole("dialog", { name: "Nuevo convenio con código" });
  await expect(panel.getByRole("form", { name: "Nuevo convenio con código" })).toBeVisible();
  const lado = (await panel.boundingBox())!;
  expect(Math.round(lado.x + lado.width)).toBe(1440);
  await panel.getByRole("button", { name: "Cerrar" }).click();
  await expect(panel).toBeHidden();
  // El acceso rápido del inicio abre el panel de alta directamente.
  await page.goto("/admin/planes?nuevo=plan");
  await expect(page.getByRole("dialog", { name: "Nuevo plan" })).toBeVisible();
});

test("PU-inicio-06: en el celular ninguna pantalla de gestión se ensancha por sus tablas", async ({
  page,
}) => {
  await entrarComo(page, "superadmin.demo");
  for (const ruta of ["/admin", "/admin/planes", "/admin/convenios", "/admin/solicitudes"]) {
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(ancho, ruta).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
});

test("PU-inicio-07: usuarios en tablas con búsqueda y filtro; crear y asignar se abren en un panel lateral", async ({
  page,
}) => {
  await entrarComo(page, "admin.demo");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/usuarios");
  const personas = page.getByRole("table", { name: "Personas" });
  await expect(personas).toBeVisible();
  // Ningún formulario a la vista: se abren desde los botones de arriba a la derecha.
  await expect(page.getByRole("form")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Rol" }).selectOption("docente");
  for (const fila of await personas.locator("tbody tr").all()) {
    await expect(fila).toContainText("Docente");
  }
  await page.getByRole("combobox", { name: "Rol" }).selectOption("");
  await page.getByLabel("Buscar por nombre o usuario").fill("docente.demo");
  await expect(personas.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Asignar estudiante" }).click();
  const panel = page.getByRole("dialog", { name: "Asignar estudiante a docente" });
  await expect(panel.getByRole("form", { name: "Asignar estudiante" })).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("table", { name: "Asignaciones" })).toBeVisible();
  await sinErroresGraves(page);
});
