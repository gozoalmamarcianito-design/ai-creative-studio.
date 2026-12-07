import { db } from "@/server/db";
import { route, parseJson, ok, clientIp, AppError } from "@/server/http";
import { loginSchema } from "@/server/validation";
import { dummyVerify, verifyPassword } from "@/server/auth/password";
import { createSession } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/rate-limit";
import { audit } from "@/server/audit";

export const POST = route(async (req) => {
  const { email, password } = await parseJson(req, loginSchema);
  const ip = clientIp(req);
  await enforceRateLimit(`login:ip:${ip}`, 30, 900);
  await enforceRateLimit(`login:email:${email}`, 8, 900, "Demasiados intentos para esta cuenta. Espera unos minutos.");
  const user = await db.user.findUnique({ where: { email } });
  const valid = user ? await verifyPassword(password, user.passwordHash) : await dummyVerify(password);
  if (!user || !valid) {
    await audit("auth.login_failed", { userId: user?.id ?? null });
    throw new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos");
  }
  if (user.status !== "ACTIVE") throw new AppError(403, "ACCOUNT_SUSPENDED", "Tu cuenta está suspendida. Contacta con el administrador.");
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id, req.headers.get("user-agent"));
  await audit("auth.login", { userId: user.id });
  return ok({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});
