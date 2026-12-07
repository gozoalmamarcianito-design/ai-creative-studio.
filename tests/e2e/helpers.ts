import { expect, type Page } from "@playwright/test";
import sharp from "sharp";

export const ADMIN = { email: "admin@e2e.test", password: "AdminE2eTest2026" };

export async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: /Entrar|Iniciar sesión/ }).click();
  await page.waitForURL(/\/studio/);
}

export async function register(page: Page, name: string, email: string, password: string) {
  await page.goto("/register");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#confirm").fill(password);
  await page.getByRole("button", { name: /Crear cuenta/ }).click();
  await page.waitForURL(/\/studio/);
  await expect(page.getByTestId("user-name")).toHaveText(name);
}

export async function pngFile(color = "#3b82f6", w = 640, h = 480) {
  return { name: "foto.png", mimeType: "image/png", buffer: await sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer() };
}
