import { expect, test } from "@playwright/test";
import { CLAVE_DEMO } from "./ayuda.ts";

test("PU-diseno-01: la galería funciona, cambia de tema y respeta la política de seguridad", async ({
  page,
}) => {
  const violaciones: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) {
      violaciones.push(m.text());
    }
  });

  await page.goto("/design");
  await expect(page.getByRole("heading", { level: 1, name: "Sistema de diseño" })).toBeVisible();

  await page.getByRole("button", { name: "Cambiar a tema oscuro" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-tema", "oscuro");

  await page.getByRole("button", { name: "Abrir diálogo" }).click();
  await expect(page.getByRole("dialog", { name: "Ejemplo de diálogo" })).toBeVisible();
  await page.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Mostrar aviso" }).click();
  await expect(page.getByText("Cambios guardados")).toBeVisible();

  await page.goto("/design/vista/conteo");
  await expect(page.locator("[data-pulso]")).toBeVisible();
  expect(violaciones).toEqual([]);
});

test("PU-diseno-02: Cancelar durante la ejecución mide al menos 56 px", async ({ page }) => {
  await page.goto("/design/vista/ejecucion");
  const caja = await page.getByRole("button", { name: "Cancelar" }).boundingBox();
  expect(caja?.height).toBeGreaterThanOrEqual(56);
});

test("PU-diseno-04: la ventana de planes tiene título, mantiene el foco y se cierra con Esc y con Cerrar", async ({
  page,
}) => {
  // Los planes salen de la ruta pública (la semilla carga 3; otras pruebas pueden agregar).
  const activos = (await (await page.request.get("/api/planes")).json()).length;
  expect(activos).toBeGreaterThanOrEqual(3);
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: "Empezar ahora" }).click();
  const ventana = page.getByRole("dialog", { name: "Planes" });
  await expect(ventana).toBeVisible();
  await expect(ventana.getByRole("article")).toHaveCount(activos);
  // El foco no sale de la ventana al recorrerla con Tab.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Tab");
    expect(await ventana.evaluate((v) => v.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(ventana).toBeHidden();

  await page.getByRole("button", { name: "Ver planes" }).first().click();
  await ventana.getByRole("button", { name: "Cerrar" }).click();
  await expect(ventana).toBeHidden();

  await page.goto("/planes");
  await expect(page.getByRole("heading", { level: 1, name: "Planes" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(activos);
});

test("PU-diseno-05: el botón se ve de 44 px en el celular y de 40 px en PC, y responde en 48 × 48 px", async ({
  page,
}) => {
  for (const [tamano, ancho, alto, visual] of [
    ["celular", 390, 844, 44],
    ["PC", 1440, 900, 40],
  ] as const) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto("/design");
    const boton = page.getByRole("button", { name: "Abrir diálogo" });
    await boton.scrollIntoViewIfNeeded();
    const caja = (await boton.boundingBox())!;
    expect(Math.round(caja.height), tamano).toBe(visual);
    // El recuadro invisible (::before) agranda el área táctil a 48 × 48 px.
    const area = await boton.evaluate((b) => {
      const a = getComputedStyle(b, "::before");
      const r = b.getBoundingClientRect();
      const px = (v: string) => Number.parseFloat(v);
      return {
        alto: r.height - px(a.top) - px(a.bottom),
        ancho: r.width - px(a.left) - px(a.right),
      };
    });
    expect(area.alto).toBeGreaterThanOrEqual(48);
    expect(area.ancho).toBeGreaterThanOrEqual(48);
    // Y responde de verdad: un toque por encima del borde visible llega al botón.
    const blanco = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.closest("button")?.textContent ?? null,
      [caja.x + caja.width / 2, caja.y - (48 - visual) / 2 + 0.5],
    );
    expect(blanco).toBe("Abrir diálogo");
  }
});

test("PU-diseno-06: en PC el contenido llega a 1280 px y usa columnas; en el celular se apila", async ({
  page,
}) => {
  const lado = async () => {
    const nombre = (await page.getByLabel("Tu nombre").boundingBox())!;
    const institucion = (await page.getByLabel(/^Institución/).boundingBox())!;
    return Math.abs(nombre.y - institucion.y) < 1 && institucion.x > nombre.x;
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/solicitar-acceso");
  const contenido = (await page.locator("main").boundingBox())!;
  expect(contenido.width).toBeGreaterThan(1200);
  expect(contenido.width).toBeLessThanOrEqual(1280 + 2 * 32);
  expect(await lado()).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await lado()).toBe(false);

  // La lista de estudiantes del docente: dos columnas en PC.
  const r = await page.request.post("/api/auth/login", {
    data: { usuario: "docente.demo", clave: CLAVE_DEMO },
    headers: { "x-skilltrack-csrf": "1" },
  });
  expect(r.status()).toBe(200);
  await page.setViewportSize({ width: 1440, height: 900 });
  // Sin la animación de entrada de la lista, que desplaza las filas mientras aparecen.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/estudiantes");
  const filas = page.locator("main .lista > li");
  await expect(filas.first()).toBeVisible();
  const [a, b] = [(await filas.nth(0).boundingBox())!, (await filas.nth(1).boundingBox())!];
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
});

test("PU-diseno-07: el inicio empieza con un saludo de una línea y enseguida el tablero del rol", async ({
  page,
}) => {
  const r = await page.request.post("/api/auth/login", {
    data: { usuario: "estudiante.demo", clave: CLAVE_DEMO },
    headers: { "x-skilltrack-csrf": "1" },
  });
  expect(r.status()).toBe(200);
  for (const [ancho, alto, ilustracion] of [
    [390, 844, false],
    [1440, 900, true],
  ] as const) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto("/inicio");
    const saludo = page.getByRole("heading", { level: 1, name: /^¡Hola, / });
    await expect(saludo).toBeVisible();
    const tamano = await saludo.evaluate((h) => Number.parseFloat(getComputedStyle(h).fontSize));
    expect(tamano).toBeLessThanOrEqual(20);
    // El tablero empieza enseguida: el resumen queda en la primera pantalla, cerca del saludo.
    const resumen = (await page.getByRole("region", { name: "Resumen" }).boundingBox())!;
    const titulo = (await saludo.boundingBox())!;
    expect(resumen.y - (titulo.y + titulo.height)).toBeLessThan(120);
    await expect(page.locator(".saludo-ilustracion")).toBeVisible({ visible: ilustracion });
  }
});
