import { db } from "@/server/db";
import { route, ok, parseJson, notFound } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { projectSchema } from "@/server/validation";
import { serializeAsset } from "@/server/assets";

type Ctx = { params: Promise<{ id: string }> };

async function owned(userId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, userId } });
  if (!p) throw notFound("Proyecto no encontrado");
  return p;
}

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const p = await owned(user.id, (await params).id);
  const [assets, flyers] = await Promise.all([
    db.asset.findMany({ where: { projectId: p.id, userId: user.id }, orderBy: { createdAt: "desc" } }),
    db.flyerDesign.findMany({ where: { projectId: p.id, userId: user.id }, orderBy: { updatedAt: "desc" } }),
  ]);
  return ok({ project: p, assets: assets.map(serializeAsset), flyers });
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const p = await owned(user.id, (await params).id);
  const body = await parseJson(req, projectSchema.partial());
  const project = await db.project.update({ where: { id: p.id }, data: body });
  return ok({ project });
});

/** Borra el proyecto; sus archivos se conservan en la galería (sin proyecto). */
export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const p = await owned(user.id, (await params).id);
  await db.project.delete({ where: { id: p.id } });
  return ok({ ok: true });
});
