import { db } from "./db";
import { tooMany } from "./http";

/**
 * Limitador de ventana fija respaldado en PostgreSQL (funciona con varias
 * instancias del servidor). Devuelve el número de peticiones en la ventana.
 */
export async function hit(key: string, windowSec: number): Promise<{ count: number; resetAt: Date }> {
  // Hora UTC explícita: las columnas guardan UTC sin zona (ver claimNextJob).
  const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'UTC') + make_interval(secs => ${windowSec}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."resetAt" < (now() AT TIME ZONE 'UTC') THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" < (now() AT TIME ZONE 'UTC') THEN (now() AT TIME ZONE 'UTC') + make_interval(secs => ${windowSec}) ELSE "RateLimitBucket"."resetAt" END
    RETURNING "count", "resetAt"`;
  return rows[0];
}

export async function enforceRateLimit(key: string, limit: number, windowSec: number, message?: string) {
  const { count, resetAt } = await hit(key, windowSec);
  if (count > limit) {
    const retryAfter = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));
    throw tooMany(message ?? `Demasiadas solicitudes. Inténtalo de nuevo en ${retryAfter} s.`, retryAfter);
  }
}

export async function cleanupRateLimits() {
  await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 3600_000) } } });
}
