import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas end-to-end sobre la compilación de producción (`npm run build`),
 * con una base de datos de pruebas y el servidor simulado de proveedores de IA.
 * Nunca usan claves reales ni la base de datos principal.
 */
const PORT = 3100;
const MOCK = "http://localhost:4010";
export const TEST_ENV = {
  NODE_ENV: "production",
  APP_URL: `http://localhost:${PORT}`,
  APP_SECRET: "e2e-secret-0123456789abcdef0123456789",
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://studio:studio_dev_pw@localhost:5432/ai_studio_test",
  STORAGE_DIR: "./storage-test",
  OPENAI_API_KEY: "test-key",
  OPENAI_BASE_URL: `${MOCK}/v1`,
  STABILITY_API_KEY: "test-key",
  STABILITY_BASE_URL: MOCK,
  REPLICATE_API_TOKEN: "test-key",
  REPLICATE_BASE_URL: `${MOCK}/v1`,
  ANTHROPIC_API_KEY: "test-key",
  ANTHROPIC_BASE_URL: MOCK,
  CLOUDFLARE_ACCOUNT_ID: "test-account",
  CLOUDFLARE_API_TOKEN: "test-token",
  CLOUDFLARE_BASE_URL: `${MOCK}/client/v4`,
  SEED_ADMIN_EMAIL: "admin@e2e.test",
  SEED_ADMIN_PASSWORD: "AdminE2eTest2026",
};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec/ },
  ],
  webServer: [
    { command: "npx tsx tests/mock-ai-server.ts", url: `${MOCK}/health`, reuseExistingServer: false, env: { MOCK_PORT: "4010" } },
    { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/api/health`, reuseExistingServer: false, env: TEST_ENV, timeout: 60_000 },
  ],
});
