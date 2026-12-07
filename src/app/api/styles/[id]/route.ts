import { db } from "@/server/db";
import { route, ok, parseJson, notFound } from "@/server/http";
import { requirePermission } from "@/server/auth/session";
import { styleSchema } from "@/server/validation";
import { audit } from "@/server/audit";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requirePermission("styles.manage");
  const { id } = await params;
  if (!(await db.stylePreset.findUnique({ where: { id } }))) throw notFound();
  const body = await parseJson(req, styleSchema.partial());
  const style = await db.stylePreset.update({ where: { id }, data: body });
  await audit("style.update", { userId: user.id, target: id });
  return ok({ style });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requirePermission("styles.manage");
  const { id } = await params;
  const res = await db.stylePreset.deleteMany({ where: { id } });
  if (!res.count) throw notFound();
  await audit("style.delete", { userId: user.id, target: id });
  return ok({ ok: true });
});
