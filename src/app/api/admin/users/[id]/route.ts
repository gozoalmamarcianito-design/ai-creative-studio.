import { z } from "zod";
import { db } from "@/server/db";
import { route, ok, parseJson, notFound, AppError } from "@/server/http";
import { requirePermission, revokeAllSessions } from "@/server/auth/session";
import { storage } from "@/server/storage";
import { audit } from "@/server/audit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({
  role: z.enum(["ADMIN", "EDITOR", "USER"]).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  dailyQuota: z.number().int().min(0).max(100000).nullable().optional(),
  name: z.string().trim().min(2).max(80).optional(),
});

async function assertNotLastAdmin(userId: string) {
  const admins = await db.user.count({ where: { role: "ADMIN", status: "ACTIVE", id: { not: userId } } });
  if (admins === 0) throw new AppError(400, "LAST_ADMIN", "Debe quedar al menos un administrador activo");
}

export const PATCH = route<Ctx>(async (req, { params }) => {
  const admin = await requirePermission("users.manage");
  const { id } = await params;
  const target = await db.user.findUnique({ where: { id } });
  if (!target) throw notFound("Usuario no encontrado");
  const body = await parseJson(req, schema);
  if (target.role === "ADMIN" && ((body.role && body.role !== "ADMIN") || body.status === "SUSPENDED")) await assertNotLastAdmin(id);
  const user = await db.user.update({ where: { id }, data: body, select: { id: true, email: true, name: true, role: true, status: true, dailyQuota: true } });
  if (body.status === "SUSPENDED") await revokeAllSessions(id);
  await audit("admin.user_update", { userId: admin.id, target: id, metadata: body });
  return ok({ user });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const admin = await requirePermission("users.manage");
  const { id } = await params;
  if (id === admin.id) throw new AppError(400, "SELF_DELETE", "No puedes eliminar tu propia cuenta desde el panel");
  const target = await db.user.findUnique({ where: { id } });
  if (!target) throw notFound("Usuario no encontrado");
  if (target.role === "ADMIN") await assertNotLastAdmin(id);
  const assets = await db.asset.findMany({ where: { userId: id }, select: { storageKey: true, thumbKey: true } });
  await db.user.delete({ where: { id } });
  const st = storage();
  for (const a of assets) {
    await st.delete(a.storageKey).catch(() => {});
    if (a.thumbKey) await st.delete(a.thumbKey).catch(() => {});
  }
  await audit("admin.user_delete", { userId: admin.id, target: id, metadata: { assets: assets.length } });
  return ok({ ok: true });
});
