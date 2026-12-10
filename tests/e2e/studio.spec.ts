import { expect, test, type Page } from "@playwright/test";
import fs from "fs";
import sharp from "sharp";
import { ADMIN, login, pngFile, register } from "./helpers";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "10.0.0.2" } });

const user = { name: "Marta Studio", email: `marta.${Date.now()}@e2e.test`, password: "Clave12345Segura" };

test.describe.configure({ mode: "serial" });
let page: Page;

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": "10.0.0.2" } });
  await register(page, user.name, user.email, user.password);
});
test.afterAll(() => page.close());

async function downloadOf(p: Page, action: () => Promise<unknown>) {
  const [dl] = await Promise.all([p.waitForEvent("download"), action()]);
  const file = await dl.path();
  return { name: dl.suggestedFilename(), data: fs.readFileSync(file) };
}

test("subir imágenes a la galería y rechazar archivos falsos", async () => {
  await page.goto("/studio/gallery");
  await page.getByTestId("upload-input").setInputFiles(await pngFile("#3b82f6"));
  await expect(page.getByTestId("gallery-item")).toHaveCount(1);
  await page.getByTestId("upload-input").setInputFiles(await pngFile("#f59e0b", 600, 600));
  await expect(page.getByTestId("gallery-item")).toHaveCount(2);

  await page.getByTestId("upload-input").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("<svg><script>alert(1)</script></svg>") });
  await expect(page.getByText(/Formato no permitido/).first()).toBeVisible();
  await expect(page.getByTestId("gallery-item")).toHaveCount(2);
});

test("generar una imagen con IA y descargarla", async () => {
  await page.goto("/studio/generate");
  await page.getByPlaceholder(/faro/).fill("Un faro en un acantilado al atardecer");
  await page.getByRole("button", { name: "Generar", exact: true }).click();
  const img = page.getByTestId("results").locator("img").first();
  await expect(img).toBeVisible({ timeout: 45_000 });

  const png = await downloadOf(page, () => page.getByTestId("results").getByRole("link", { name: "png" }).first().click());
  expect((await sharp(png.data).metadata()).format).toBe("png");
  const jpg = await downloadOf(page, () => page.getByTestId("results").getByRole("link", { name: "jpg" }).first().click());
  expect((await sharp(jpg.data).metadata()).format).toBe("jpeg");
});

test("buscar un estilo de tatuaje y generar 10 imágenes de una vez", async () => {
  await page.goto("/studio/generate");
  await page.getByPlaceholder(/faro/).fill("Un dragón enroscado");
  await page.getByLabel("Buscar estilo").fill("irezumi");
  await page.getByTestId("style-picker").getByRole("button", { name: "Japonés irezumi" }).click();
  await expect(page.getByTestId("style-picker")).toContainText("Tatuajes");
  await page.locator("#count").selectOption("10");
  await page.getByRole("button", { name: "Generar", exact: true }).click();
  await expect(page.getByTestId("results").locator("img")).toHaveCount(10, { timeout: 60_000 });
  const r = await page.request.get("/api/jobs?type=IMAGE_GENERATE&limit=1");
  const { jobs } = (await r.json()) as { jobs: { input: { prompt: string; count: number }; assetIds: string[] }[] };
  expect(jobs[0].input.prompt).toContain("irezumi");
  expect(jobs[0].assetIds).toHaveLength(10);
});

test("subir 12 imágenes de referencia y que la IA tome ideas de ellas", async () => {
  await page.goto("/studio/generate");
  await page.getByPlaceholder(/faro/).fill("Un castillo en la montaña");
  const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#0ea5e9", "#6366f1", "#a855f7", "#ec4899", "#78716c", "#111827", "#f5f5f4"];
  const files = await Promise.all(colors.map(async (c, i) => ({ ...(await pngFile(c, 300 + i, 300)), name: `ref${i}.png` })));
  await page.getByTestId("reference-upload").setInputFiles(files);
  await expect(page.getByTestId("reference-picker")).toContainText("(12/20)", { timeout: 30_000 });
  await page.getByRole("button", { name: "Generar", exact: true }).click();
  await expect(page.getByTestId("results").locator("img")).toHaveCount(1, { timeout: 60_000 });
  const { jobs } = (await (await page.request.get("/api/jobs?type=IMAGE_GENERATE&limit=1")).json()) as { jobs: { input: { referenceAssetIds: string[] }; assetIds: string[] }[] };
  expect(jobs[0].input.referenceAssetIds).toHaveLength(12);
  const { asset } = (await (await page.request.get(`/api/assets/${jobs[0].assetIds[0]}`)).json()) as { asset: { prompt: string } };
  expect(asset.prompt).toContain("Inspired by the reference images");
});

test("los rechazos por política de contenido se muestran al usuario", async () => {
  await page.goto("/studio/generate");
  await page.getByPlaceholder(/faro/).fill("FORBIDDEN contenido de prueba");
  await page.getByRole("button", { name: "Generar", exact: true }).click();
  await expect(page.getByTestId("job-error").first()).toContainText(/políticas de contenido/, { timeout: 45_000 });
});

test("mejorar el prompt con IA", async () => {
  await page.goto("/studio/generate");
  const box = page.getByPlaceholder(/faro/);
  await box.fill("un gato");
  await page.getByRole("button", { name: /Mejorar prompt/ }).click();
  await expect(box).not.toHaveValue("un gato");
});

test("editor: rotar, guardar y quitar el fondo con IA", async () => {
  await page.goto("/studio/gallery");
  await page.getByTestId("gallery-item").last().getByRole("button").first().click();
  await page.getByRole("link", { name: /Editar/ }).click();
  await expect(page.getByTestId("image-size")).toHaveText(/640 × 480/);
  await page.getByRole("tab", { name: "Transformar" }).click();
  await page.getByRole("button", { name: "Rotar a la derecha" }).click();
  await expect(page.getByTestId("image-size")).toHaveText(/480 × 640/);
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page.getByTestId("image-size")).toHaveText(/640 × 480/);
  await page.getByRole("button", { name: "Rehacer" }).click();
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Imagen guardada en tu galería")).toBeVisible();

  await page.getByRole("tab", { name: "IA", exact: true }).click();
  await page.getByLabel("Operación").selectOption("removeBackground");
  await page.getByRole("button", { name: "Aplicar con IA" }).click();
  await expect(page.getByText("Edición con IA aplicada y guardada en la galería")).toBeVisible({ timeout: 45_000 });

  await page.getByRole("button", { name: "Analizar imagen con IA" }).click();
  await expect(page.getByTestId("description")).not.toBeEmpty();
});

test("flyers: crear desde plantilla, exportar PNG/PDF y guardar en la galería", async () => {
  await page.goto("/studio/flyers");
  await page.getByTestId("templates").locator("button").first().click();
  await page.waitForURL(/\/studio\/flyers\/[^/]+$/);
  const title = page.locator("#f-title");
  await title.fill("Inauguración E2E");
  await expect(page.getByTestId("save-state")).toContainText(/sin guardar|Guardado/);

  const png = await downloadOf(page, () => page.getByRole("button", { name: "PNG" }).click());
  const meta = await sharp(png.data).metadata();
  expect(meta.format).toBe("png");
  expect(meta.width).toBe(1080);
  const pdf = await downloadOf(page, () => page.getByRole("button", { name: "PDF" }).click());
  expect(pdf.data.subarray(0, 5).toString()).toBe("%PDF-");
  await page.getByRole("button", { name: "A la galería" }).click();
  await expect(page.getByText("Flyer guardado en la galería")).toBeVisible();
  await page.goto("/studio/gallery");
  await page.getByLabel("Origen").selectOption("FLYER");
  await expect(page.getByTestId("gallery-item")).toHaveCount(1);
});

test("videos: presentación animada desde imágenes", async () => {
  await page.goto("/studio/videos");
  await page.getByRole("button", { name: "Añadir imágenes" }).click();
  const grid = page.getByTestId("asset-picker-grid");
  await grid.locator("button").nth(0).click();
  await grid.locator("button").nth(1).click();
  await page.getByRole("button", { name: /Usar 2 seleccionadas/ }).click();
  await expect(page.getByTestId("slides").locator("img")).toHaveCount(2);
  await page.getByRole("button", { name: /Crear video/ }).click();
  await expect(page.getByTestId("videos").locator("video")).toHaveCount(1, { timeout: 60_000 });
});

test("videos: generación con IA (texto → video)", async () => {
  await page.goto("/studio/videos");
  await page.getByRole("tab", { name: /Texto → video/ }).click();
  await page.getByLabel("Describe la escena").fill("Olas rompiendo en la costa al amanecer");
  await page.getByRole("button", { name: "Generar video con IA" }).click();
  await expect(page.getByTestId("videos").locator("video")).toHaveCount(2, { timeout: 60_000 });
});

test("videos: video por escenas gratis (15 s)", async () => {
  await page.goto("/studio/videos");
  await page.getByRole("tab", { name: /Texto → video/ }).click();
  await page.getByLabel("Describe la escena").fill("Un faro en la costa durante una tormenta");
  await page.locator("#dur").selectOption("15");
  await page.getByLabel("Proveedor de IA").selectOption("storyboard");
  await page.getByRole("button", { name: "Generar video con IA" }).click();
  await expect(page.getByTestId("videos").locator("video")).toHaveCount(3, { timeout: 90_000 });
  await expect(page.getByTestId("videos")).toContainText("storyboard");
});

test("proyectos: crear y abrir", async () => {
  await page.goto("/studio/projects");
  await page.getByRole("button", { name: "Nuevo proyecto" }).click();
  await page.getByLabel("Nombre").fill("Campaña de verano");
  await page.getByRole("button", { name: /Crear|Guardar/ }).last().click();
  await expect(page.getByTestId("project-name")).toHaveText("Campaña de verano");
});

test("perfil: muestra el uso de hoy", async () => {
  await page.goto("/studio/profile");
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  await expect(page.getByText(/generaciones/i).first()).toBeVisible();
});

test("los archivos de un usuario no son accesibles para otro", async ({ browser }) => {
  const r = await page.request.get("/api/assets?limit=1");
  const { items } = await r.json();
  const id = items[0].id;
  const other = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": "10.0.0.2" } });
  await register(other, "Intruso", `intruso.${Date.now()}@e2e.test`, "Clave12345Segura");
  expect((await other.request.get(`/api/assets/${id}`)).status()).toBe(404);
  expect((await other.request.get(`/api/assets/${id}/file`)).status()).toBe(404);
  expect((await other.request.delete(`/api/assets/${id}`)).status()).toBe(404);
  await other.close();
});

test("administración: usuarios, ajustes y registros", async ({ browser }) => {
  const admin = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": "10.0.0.2" } });
  await login(admin, ADMIN.email, ADMIN.password);
  await admin.goto("/studio/admin");
  await expect(admin.getByText("Usuarios").first()).toBeVisible();
  await admin.goto("/studio/admin/users");
  await expect(admin.getByTestId("users-table")).toContainText(user.email);
  await admin.getByLabel(`Rol de ${user.email}`).selectOption("EDITOR");
  await expect(admin.getByText("Usuario actualizado")).toBeVisible();

  await admin.goto("/studio/admin/settings");
  await expect(admin.getByTestId("providers-admin")).toContainText("Luma");
  await admin.getByLabel("Generaciones / minuto").fill("12");
  await admin.getByRole("button", { name: "Guardar configuración" }).click();
  await expect(admin.getByText("Configuración guardada")).toBeVisible();

  await admin.goto("/studio/admin/logs");
  await expect(admin.locator("table")).toContainText(/Generación|Edición|Video/);
  await admin.close();
});
