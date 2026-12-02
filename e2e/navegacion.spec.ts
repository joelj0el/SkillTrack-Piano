import { expect, test, type Page } from "@playwright/test";
import { CLAVE_DEMO } from "./ayuda.ts";

async function entrarComo(page: Page, usuario: string) {
  const r = await page.request.post("/api/auth/login", {
    data: { usuario, clave: CLAVE_DEMO },
    headers: { "x-skilltrack-csrf": "1" },
  });
  expect(r.status()).toBe(200);
}

test("PU-nav-06: en el celular, barra de 56 px, pestañas del rol con «Más», logo al inicio y «Volver»", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarComo(page, "estudiante.demo");
  await page.goto("/catalogo");

  const barra = (await page.getByRole("banner").boundingBox())!;
  expect(Math.round(barra.height)).toBeLessThanOrEqual(57);

  const pestanas = page.getByRole("navigation", { name: "Principal" });
  await expect(pestanas.getByRole("link")).toHaveText([
    "Inicio",
    "Tareas",
    "Ejercicios",
    "Progreso",
  ]);
  await expect(pestanas.getByRole("link", { name: "Mis tareas" })).toBeVisible();
  const caja = (await pestanas.boundingBox())!;
  expect(Math.round(caja.height)).toBeGreaterThanOrEqual(56);
  expect(caja.height).toBeLessThan(64);

  await pestanas.getByRole("button", { name: "Más" }).click();
  const mas = page.getByRole("dialog", { name: "Más" });
  await mas.getByRole("link", { name: "Perfil" }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(mas).toBeHidden();

  // Pantalla secundaria: «Volver» a su pantalla padre; sin migas en el celular.
  await page.goto("/catalogo/EJ-01");
  await expect(page.getByRole("navigation", { name: "Migas de pan" })).toBeHidden();
  await page.getByRole("link", { name: "Volver a Ejercicios" }).click();
  await expect(page).toHaveURL(/\/catalogo$/);

  await page.getByRole("link", { name: /^SkillTrack-Piano: ir a/ }).click();
  await expect(page).toHaveURL(/\/inicio$/);
});

test("PU-nav-07: en PC, menú lateral con el logo al inicio y migas de pan en las pantallas secundarias", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await entrarComo(page, "docente.demo");
  await page.goto("/catalogo/EJ-01");
  const migas = page.getByRole("navigation", { name: "Migas de pan" });
  await expect(migas).toBeVisible();
  await expect(migas.getByRole("listitem")).toHaveText(["Inicio", "Ejercicios", "Ejercicio"]);
  await expect(page.getByRole("link", { name: "Volver a Ejercicios" })).toBeVisible();
  await migas.getByRole("link", { name: "Ejercicios" }).click();
  await expect(page).toHaveURL(/\/catalogo$/);
  // Las pantallas principales no llevan «Volver».
  await expect(page.getByRole("link", { name: /^Volver/ })).toHaveCount(0);
  await page
    .getByRole("complementary")
    .getByRole("link", { name: /^SkillTrack-Piano: ir a/ })
    .click();
  await expect(page).toHaveURL(/\/inicio$/);
});
