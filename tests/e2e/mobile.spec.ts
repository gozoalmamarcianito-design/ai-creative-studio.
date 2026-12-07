import { expect, test } from "@playwright/test";
import { register } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "10.0.0.3" } });

test("diseño móvil: menú lateral y generador utilizables", async ({ page }) => {
  await register(page, "Móvil E2E", `movil.${Date.now()}@e2e.test`, "Clave12345Segura");
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await page.getByRole("link", { name: "Generar imágenes" }).last().click();
  await expect(page.getByRole("heading", { name: "Generador de imágenes" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await expect(page.getByRole("button", { name: "Generar", exact: true })).toBeVisible();
});
