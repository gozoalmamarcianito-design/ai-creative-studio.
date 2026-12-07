import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/server/db";
import { route, ok, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { createAsset, serializeAsset } from "@/server/assets";
import { readFormFile, sanitizeImage } from "@/server/files/validate";
import { getSettings } from "@/server/settings";
import { enforceRateLimit } from "@/server/rate-limit";
import { idSchema } from "@/server/validation";

const listQuery = z.object({
  kind: z.enum(["IMAGE", "VIDEO"]).optional(),
  source: z.enum(["UPLOAD", "GENERATED", "EDITED", "FLYER", "VIDEO"]).optional(),
  favorite: z.enum(["1", "0"]).optional(),
  projectId: idSchema.optional(),
  q: z.string().max(100).optional(),
  cursor: idSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

export const GET = route(async (req) => {
  const user = await requireUser();
  const params = listQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where: Prisma.AssetWhereInput = { userId: user.id };
  if (params.kind) where.kind = params.kind;
  if (params.source) where.source = params.source;
  if (params.favorite === "1") where.favorite = true;
  if (params.projectId) where.projectId = params.projectId;
  if (params.q) where.OR = [{ title: { contains: params.q, mode: "insensitive" } }, { prompt: { contains: params.q, mode: "insensitive" } }];
  const items = await db.asset.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: params.limit + 1,
    ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
  });
  const hasMore = items.length > params.limit;
  const page = items.slice(0, params.limit);
  return ok({ items: page.map(serializeAsset), nextCursor: hasMore ? page[page.length - 1].id : null });
});

/** Subida de imágenes (también la usa el editor para guardar resultados). */
export const POST = route(async (req) => {
  const user = await requireUser();
  await enforceRateLimit(`upload:${user.id}`, 60, 600);
  const settings = await getSettings();
  const maxBytes = settings.maxUploadMb * 1024 * 1024;
  const form = await req.formData().catch(() => {
    throw badRequest("Se esperaba multipart/form-data");
  });
  const buf = await readFormFile(form, "file", maxBytes);
  if (!buf) throw badRequest("No se envió ningún archivo (campo 'file')");
  const clean = await sanitizeImage(buf, maxBytes);
  const sourceField = String(form.get("source") ?? "UPLOAD");
  const source = sourceField === "EDITED" ? "EDITED" : "UPLOAD";
  const sourceAssetId = form.get("sourceAssetId");
  let parent = null;
  if (typeof sourceAssetId === "string" && sourceAssetId) {
    parent = await db.asset.findFirst({ where: { id: sourceAssetId, userId: user.id }, select: { id: true, prompt: true, projectId: true, title: true } });
  }
  const title = String(form.get("title") ?? "").slice(0, 200) || (parent?.title ? `${parent.title} (editada)` : null);
  const projectId = (form.get("projectId") as string | null) || parent?.projectId || null;
  const asset = await createAsset({
    userId: user.id,
    data: clean.data,
    mimeType: clean.mime,
    source,
    title,
    projectId,
    prompt: parent?.prompt ?? null,
    metadata: parent ? { sourceAssetId: parent.id, editor: true } : {},
  });
  return ok({ asset: serializeAsset(asset) }, { status: 201 });
});
