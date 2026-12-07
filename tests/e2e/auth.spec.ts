import { expect, test } from "@playwright/test";
import { ADMIN, login, register } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "10.0.0.1" } });

test("la portada enlaza al registro y al acceso", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Crear cuenta|Empezar/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Iniciar sesión|Entrar/ }).first()).toBeVisible();
});

test("las rutas del estudio exigen sesión", async ({ page, request }) => {
  await page.goto("/studio/gallery");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudio%2Fgallery/);
  const r = await request.get("/api/assets");
  expect(r.status()).toBe(401);
});

test("registro, cierre de sesión e inicio de sesión", async ({ page }) => {
  const email = `laura.${Date.now()}@e2e.test`;
  await register(page, "Laura E2E", email, "Clave12345Segura");
  await expect(page.getByRole("heading", { name: /Hola, Laura/ })).toBeVisible();

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await page.waitForURL(/\/login/);

  await page.getByLabel("Correo electrónico").fill(email);
  await page.locator("#password").fill("ClaveIncorrecta99");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText(/incorrect/i)).toBeVisible();

  await login(page, email, "Clave12345Segura");
  await expect(page.getByTestId("user-name")).toHaveText("Laura E2E");
});

test("el registro rechaza contraseñas débiles", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Nombre").fill("Débil");
  await page.getByLabel("Correo electrónico").fill(`debil.${Date.now()}@e2e.test`);
  await page.locator("#password").fill("corta");
  await page.locator("#confirm").fill("corta");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/register/);
});

test("un usuario normal no accede a la administración", async ({ page }) => {
  await register(page, "Pablo E2E", `pablo.${Date.now()}@e2e.test`, "Clave12345Segura");
  await expect(page.getByRole("link", { name: "Administración" })).toHaveCount(0);
  await page.goto("/studio/admin/users");
  await expect(page).not.toHaveURL(/\/admin/);
  const r = await page.request.get("/api/admin/users");
  expect(r.status()).toBe(403);
});

test("las peticiones de otro origen se bloquean (CSRF)", async ({ request }) => {
  const r = await request.post("/api/auth/login", { headers: { Origin: "https://evil.example" }, data: ADMIN });
  expect(r.status()).toBe(403);
});
