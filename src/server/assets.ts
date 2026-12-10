import type { Asset, AssetSource, Prisma } from "@prisma/client";
import { db } from "./db";
import { storage } from "./storage";
import { randomToken } from "./crypto";
import { imageSize, makeImageThumbnail, videoInfoAndThumb } from "./files/media";
import { AppError, notFound } from "./http";
import { logger } from "./logger";

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export interface CreateAssetInput {
  userId: string;
  data: Buffer;
  mimeType: string;
  source: AssetSource;
  projectId?: string | null;
  jobId?: string | null;
  title?: string | null;
  prompt?: string | null;
  provider?: string | null;
  model?: string | null;
  metadata?: Record<string, unknown>;
}

/** Guarda un archivo (imagen o video) con miniatura y crea su registro. */
export async function createAsset(input: CreateAssetInput): Promise<Asset> {
  const isVideo = input.mimeType.startsWith("video/");
  const ext = EXT[input.mimeType] ?? "bin";
  const base = `users/${input.userId}/${new Date().toISOString().slice(0, 7)}/${Date.now()}-${randomToken(9)}`;
  const storageKey = `${base}.${ext}`;
  const thumbKey = `${base}.thumb.webp`;

  let width: number | null = null;
  let height: number | null = null;
  let durationSec: number | null = null;
  let thumb: Buffer | null = null;

  if (isVideo) {
    try {
      const { info, thumb: t } = await videoInfoAndThumb(input.data);
      width = info.width;
      height = info.height;
      durationSec = info.duration;
      thumb = t;
    } catch (e) {
      logger.warn("No se pudo generar miniatura de video", { err: e });
    }
  } else {
    const s = await imageSize(input.data);
    width = s.width;
    height = s.height;
    thumb = await makeImageThumbnail(input.data);
  }

  const st = storage();
  await st.put(storageKey, input.data, input.mimeType);
  if (thumb) await st.put(thumbKey, thumb, "image/webp");

  // Si el proyecto no pertenece al usuario, se ignora.
  let projectId = input.projectId ?? null;
  if (projectId) {
    const p = await db.project.findFirst({ where: { id: projectId, userId: input.userId }, select: { id: true } });
    if (!p) projectId = null;
  }

  return db.asset.create({
    data: {
      userId: input.userId,
      projectId,
      jobId: input.jobId ?? null,
      kind: isVideo ? "VIDEO" : "IMAGE",
      source: input.source,
      title: input.title?.slice(0, 200) ?? null,
      storageKey,
      thumbKey: thumb ? thumbKey : null,
      mimeType: input.mimeType,
      sizeBytes: input.data.length,
      width,
      height,
      durationSec,
      prompt: input.prompt?.slice(0, 4000) ?? null,
      provider: input.provider ?? null,
      model: input.model ?? null,
      metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}

/** Obtiene un recurso verificando que pertenezca al usuario (control de acceso). */
export async function getOwnedAsset(userId: string, assetId: string): Promise<Asset> {
  const asset = await db.asset.findFirst({ where: { id: assetId, userId } });
  if (!asset) throw notFound("Archivo no encontrado");
  return asset;
}

/** Comprueba que todas las imágenes indicadas existen y pertenecen al usuario. */
export async function assertOwnedImages(userId: string, ids: string[] | undefined | null): Promise<void> {
  const unique = [...new Set(ids ?? [])];
  if (!unique.length) return;
  const count = await db.asset.count({ where: { id: { in: unique }, userId, kind: "IMAGE" } });
  if (count !== unique.length) throw new AppError(400, "INVALID_REFERENCE", "Alguna imagen de referencia no existe o no te pertenece");
}

export async function readAsset(asset: Pick<Asset, "storageKey">): Promise<Buffer> {
  return storage().get(asset.storageKey);
}

export async function deleteAsset(asset: Asset) {
  await db.asset.delete({ where: { id: asset.id } });
  const st = storage();
  await st.delete(asset.storageKey).catch(() => {});
  if (asset.thumbKey) await st.delete(asset.thumbKey).catch(() => {});
}

/** Forma pública (para el cliente) de un recurso. */
export function serializeAsset(a: Asset) {
  return {
    id: a.id,
    kind: a.kind,
    source: a.source,
    title: a.title,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    width: a.width,
    height: a.height,
    durationSec: a.durationSec,
    prompt: a.prompt,
    provider: a.provider,
    model: a.model,
    favorite: a.favorite,
    projectId: a.projectId,
    metadata: a.metadata,
    createdAt: a.createdAt.toISOString(),
    url: `/api/assets/${a.id}/file`,
    thumbUrl: a.thumbKey ? `/api/assets/${a.id}/file?thumb=1` : `/api/assets/${a.id}/file`,
  };
}
export type AssetDTO = ReturnType<typeof serializeAsset>;
