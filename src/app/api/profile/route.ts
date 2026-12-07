import { db } from "@/server/db";
import { route, parseJson, ok, AppError } from "@/server/http";
import { profileSchema } from "@/server/validation";
import { requireUser, destroySession } from "@/server/auth/session";
import { verifyPassword } from "@/server/auth/password";
import { storage } from "@/server/storage";
import { audit } from "@/server/audit";
import { z } from "zod";

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const { name } = await parseJson(req, profileSchema);
  const updated = await db.user.update({ where: { id: user.id }, data: { name }, select: { id: true, name: true, email: true, role: true } });
  return ok({ user: updated });
});

/** Elimina la cuenta y todos sus archivos (derecho de supresión). */
export const DELETE = route(async (req) => {
  const user = await requireUser();
  const { password } = await parseJson(req, z.object({ password: z.string().min(1).max(200) }));
  const full = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(password, full.passwordHash))) throw new AppError(400, "INVALID_PASSWORD", "Contraseña incorrecta");
  if (full.role === "ADMIN" && (await db.user.count({ where: { role: "ADMIN", status: "ACTIVE" } })) <= 1) {
    throw new AppError(400, "LAST_ADMIN", "No puedes eliminar la única cuenta de administrador");
  }
  const assets = await db.asset.findMany({ where: { userId: user.id }, select: { storageKey: true, thumbKey: true } });
  await destroySession();
  await db.user.delete({ where: { id: user.id } });
  const st = storage();
  for (const a of assets) {
    await st.delete(a.storageKey).catch(() => {});
    if (a.thumbKey) await st.delete(a.thumbKey).catch(() => {});
  }
  await audit("user.delete_self", { target: user.id, metadata: { assets: assets.length } });
  return ok({ ok: true });
});
