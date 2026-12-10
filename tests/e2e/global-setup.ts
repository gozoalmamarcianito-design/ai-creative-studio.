import { execSync } from "child_process";
import { TEST_ENV } from "../../playwright.config";

/**
 * Prepara la base de datos de pruebas sin borrar datos: aplica migraciones
 * pendientes y ejecuta el seed (idempotente). Cada prueba usa correos únicos.
 */
export default async function globalSetup() {
  const env = { ...process.env, ...TEST_ENV, NODE_ENV: "test" } as NodeJS.ProcessEnv & { DATABASE_URL: string };
  if (!/test/.test(env.DATABASE_URL)) throw new Error("E2E sólo puede usar una base de datos cuyo nombre contenga 'test'.");
  execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "inherit" });
  // Sólo en la BD de pruebas: reinicia los contadores de límite de uso entre ejecuciones.
  execSync(`psql "${env.DATABASE_URL}" -c 'DELETE FROM "RateLimitBucket"'`, { stdio: "inherit" });
  // La base de pruebas usa una zona horaria distinta de UTC, como PostgreSQL en un Windows
  // configurado en Argentina: así se detecta cualquier consulta que compare con now() local.
  execSync(`psql "${env.DATABASE_URL}" -c "DO \\$\\$ BEGIN EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'America/Argentina/Buenos_Aires'); END \\$\\$"`, { stdio: "inherit" });
}
