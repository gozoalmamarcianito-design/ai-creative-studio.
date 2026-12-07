import { db } from "@/server/db";
import { route, parseJson, ok, AppError } from "@/server/http";
import { changePasswordSchema } from "@/server/validation";
import { requireUser, revokeAllSessions, createSession } from "@/server/auth/session";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { enforceRateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

export const POST = route(async (req) => {
  const user = await requireUser();
  await enforceRateLimit(`pwchange:${user.id}`, 5, 900);
  const { currentPassword, newPassword } = await parseJson(req, changePasswordSchema);
  const full = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(currentPassword, full.passwordHash))) throw new AppError(400, "INVALID_PASSWORD", "La contraseña actual no es correcta");
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(newPassword) } });
  // Cierra todas las demás sesiones y mantiene la actual con un token nuevo.
  await revokeAllSessions(user.id);
  await createSession(user.id, req.headers.get("user-agent"));
  await audit("user.password_change", { userId: user.id });
  return ok({ ok: true });
});
