import { db } from "@/server/db";
import { route, parseJson, ok, clientIp, AppError } from "@/server/http";
import { registerSchema } from "@/server/validation";
import { hashPassword } from "@/server/auth/password";
import { createSession } from "@/server/auth/session";
import { enforceRateLimit } from "@/server/rate-limit";
import { getSettings } from "@/server/settings";
import { audit } from "@/server/audit";

export const POST = route(async (req) => {
  await enforceRateLimit(`register:${clientIp(req)}`, 5, 3600, "Demasiados registros desde esta red. Inténtalo más tarde.");
  const settings = await getSettings();
  if (!settings.allowRegistration) throw new AppError(403, "REGISTRATION_CLOSED", "El registro de nuevos usuarios está desactivado");
  const { name, email, password } = await parseJson(req, registerSchema);
  const exists = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) throw new AppError(409, "EMAIL_TAKEN", "Ya existe una cuenta con ese correo");
  const user = await db.user.create({ data: { name, email, passwordHash: await hashPassword(password), lastLoginAt: new Date() } });
  await createSession(user.id, req.headers.get("user-agent"));
  await audit("user.register", { userId: user.id });
  return ok({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, { status: 201 });
});
