// Entorno mínimo para pruebas unitarias (sin claves reales).
process.env.APP_SECRET ??= "unit-test-secret-0123456789abcdef";
process.env.DATABASE_URL ??= "postgresql://studio:studio_dev_pw@localhost:5432/ai_studio_test";
process.env.APP_URL ??= "http://localhost:3000";
const MOCK = `http://localhost:${process.env.MOCK_PORT ?? 4011}`;
Object.assign(process.env, {
  MOCK_PORT: process.env.MOCK_PORT ?? "4011",
  OPENAI_API_KEY: "test-key",
  OPENAI_BASE_URL: `${MOCK}/v1`,
  STABILITY_API_KEY: "test-key",
  STABILITY_BASE_URL: MOCK,
  REPLICATE_API_TOKEN: "test-key",
  REPLICATE_BASE_URL: `${MOCK}/v1`,
  ANTHROPIC_API_KEY: "test-key",
  ANTHROPIC_BASE_URL: MOCK,
});
Object.assign(process.env, {
  CLOUDFLARE_ACCOUNT_ID: "test-account",
  CLOUDFLARE_API_TOKEN: "test-token",
  CLOUDFLARE_BASE_URL: `${MOCK}/client/v4`,
});
