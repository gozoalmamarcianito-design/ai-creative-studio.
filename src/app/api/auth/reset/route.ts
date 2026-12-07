import { db } from "@/server/db";
import { route, parseJson, ok, clientIp, AppError } from "@/server/http";
import { resetSchema } from "@/server/validation";
import { enforceRateLimit } from "@/server/rate-limit";
import { sha256 } from "@/server/crypto";
import { hashPassword } from "@/server/auth/password";
import { revokeAllSessions } from "@/server/auth/session";
import { audit } from "@/server/audit";

export const POST = route(async (req) => {
  await enforceRateLimit(`reset:${clientIp(req)}`, 10, 900);
  const { token, password } = await parseJson(req, resetSchema);
  const row = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) {
    throw new AppError(400, "INVALID_TOKEN", "El enlace no es válido o ha caducado. Solicita uno nuevo.");
  }
  await db.$transaction([
    db.user.update({ where: { id: row.userId }, data: { passwordHash: await hashPassword(password) } }),
    db.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  await revokeAllSessions(row.userId);
  await audit("auth.password_reset", { userId: row.userId });
  return ok({ ok: true });
});
