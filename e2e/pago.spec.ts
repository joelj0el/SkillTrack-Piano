/**
 * Pantalla de pago con QR (diseño v3, ADR-006). Datos SINTÉTICOS: el plan y su precio los crea la
 * prueba; el pago usa el adaptador simulado (nunca llama al banco).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { CLAVE_DEMO, sesionApi, unico } from "./ayuda.ts";

const CSRF = { "x-skilltrack-csrf": "1" };

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("PU-pago-01: en PC, resumen y pasos a la izquierda y el QR grande a la derecha; en el celular, el QR arriba", async ({
  page,
}) => {
  const api = await sesionApi("superadmin.demo", CLAVE_DEMO);
  const r = await api.post("/api/admin/planes", {
    headers: CSRF,
    data: {
      nombre: unico("Plan pago").slice(0, 40),
      descripcion: "Plan sintético de la prueba E2E",
      beneficios: ["Un beneficio"],
      precio_bs: 75,
      periodo: "mensual",
      limite_docentes: null,
      limite_estudiantes: null,
      destacado: false,
      activo: true,
    },
  });
  expect(r.status(), await r.text()).toBe(201);
  const plan = (await r.json()) as { id: number };
  try {
    const usuario = unico("pago");
    const registro = await page.request.post("/api/registro", {
      headers: CSRF,
      data: {
        tipo: "independiente",
        nombre: "Persona compradora",
        correo: `${usuario}@ejemplo.org`,
        telefono: "+591 70000000",
        usuario,
        clave: "clave-compradora-1",
        institucion: `Clase ${usuario}`,
        plan_id: plan.id,
        codigo_convenio: null,
        acepta_terminos: true,
      },
    });
    expect(registro.status(), await registro.text()).toBe(201);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pago");
    const qr = page.locator(".pago-qr");
    const resumen = page.locator(".pago-resumen");
    await expect(qr).toBeVisible();
    const [cajaQr, cajaResumen] = [(await qr.boundingBox())!, (await resumen.boundingBox())!];
    expect(cajaQr.x).toBeGreaterThan(cajaResumen.x + cajaResumen.width - 1);
    expect(Math.abs(cajaQr.y - cajaResumen.y)).toBeLessThan(2);
    const imagen = (await page.locator(".qr-pago").boundingBox())!;
    expect(imagen.width).toBeGreaterThanOrEqual(300);
    expect(imagen.width).toBeLessThanOrEqual(320);

    await page.setViewportSize({ width: 390, height: 844 });
    const [qrCel, resumenCel] = [(await qr.boundingBox())!, (await resumen.boundingBox())!];
    expect(qrCel.y + qrCel.height).toBeLessThanOrEqual(resumenCel.y + 1);
    const imagenCel = (await page.locator(".qr-pago").boundingBox())!;
    expect(imagenCel.width).toBeGreaterThanOrEqual(390 * 0.7);
    expect(imagenCel.width).toBeLessThanOrEqual(390 * 0.8);
    const tamano = await page
      .locator(".pago-qr p")
      .first()
      .evaluate((p) => Number.parseFloat(getComputedStyle(p).fontSize));
    expect(tamano).toBe(15);

    const { violations } = await new AxeBuilder({ page }).analyze();
    const graves = violations.filter((v) => ["serious", "critical"].includes(v.impact ?? ""));
    expect(graves.map((v) => v.id)).toEqual([]);
  } finally {
    await api.patch(`/api/admin/planes/${plan.id}`, { headers: CSRF, data: { activo: false } });
  }
});
