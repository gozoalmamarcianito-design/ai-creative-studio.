import { db } from "@/server/db";
import { route, parseJson, ok, clientIp } from "@/server/http";
import { forgotSchema } from "@/server/validation";
import { enforceRateLimit } from "@/server/rate-limit";
import { randomToken, sha256 } from "@/server/crypto";
import { env } from "@/server/env";
import { sendPasswordResetEmail } from "@/server/mail";
import { audit } from "@/server/audit";
import { logger } from "@/server/logger";

/** Siempre responde igual para no revelar si el correo existe. */
export const POST = route(async (req) => {
  const { email } = await parseJson(req, forgotSchema);
  await enforceRateLimit(`forgot:ip:${clientIp(req)}`, 10, 3600);
  await enforceRateLimit(`forgot:email:${email}`, 3, 3600);
  const user = await db.user.findUnique({ where: { email } });
  if (user && user.status === "ACTIVE") {
    const token = randomToken(32);
    await db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    await db.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) } });
    const link = `${env().APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await sendPasswordResetEmail(user.email, user.name, link);
    } catch (e) {
      logger.error("Fallo al enviar correo de recuperación", { err: e });
    }
    await audit("auth.password_reset_requested", { userId: user.id });
  }
  return ok({ ok: true, message: "Si el correo está registrado, recibirás un enlace para restablecer la contraseña." });
});
