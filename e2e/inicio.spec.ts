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
