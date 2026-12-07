import { db } from "@/server/db";
import { route, ok, parseJson, notFound } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { deleteAsset, getOwnedAsset, serializeAsset } from "@/server/assets";
import { assetPatchSchema } from "@/server/validation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const asset = await getOwnedAsset(user.id, (await params).id);
  return ok({ asset: serializeAsset(asset) });
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const asset = await getOwnedAsset(user.id, (await params).id);
  const body = await parseJson(req, assetPatchSchema);
  if (body.projectId) {
    const p = await db.project.findFirst({ where: { id: body.projectId, userId: user.id } });
    if (!p) throw notFound("Proyecto no encontrado");
  }
  const updated = await db.asset.update({
    where: { id: asset.id },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.favorite !== undefined ? { favorite: body.favorite } : {}),
      ...(body.projectId !== undefined ? { projectId: body.projectId } : {}),
    },
  });
  return ok({ asset: serializeAsset(updated) });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const asset = await getOwnedAsset(user.id, (await params).id);
  await deleteAsset(asset);
  return ok({ ok: true });
});
