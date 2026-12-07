import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { redact, logger } from "./logger";

/** Registra una acción relevante para seguridad/administración (sin datos sensibles). */
export async function audit(action: string, opts: { userId?: string | null; target?: string; metadata?: Record<string, unknown> } = {}) {
  try {
    await db.auditLog.create({
      data: {
        action,
        userId: opts.userId ?? null,
        target: opts.target,
        metadata: (redact(opts.metadata ?? {}) as Prisma.InputJsonValue) ?? {},
      },
    });
  } catch (e) {
    logger.warn("No se pudo escribir el log de auditoría", { action, err: e });
  }
}
