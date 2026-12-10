import type { Job } from "@prisma/client";
import { db } from "../../db";
import { createAsset, readAsset } from "../../assets";
import { storage } from "../../storage";
import { getProvider } from "../../ai/registry";
import { AIError } from "../../ai/errors";
import { imageEditInput, imageGenerateInput } from "../schemas";
import { sanitizeImage } from "../../files/validate";
import { referenceNotes, withReferences } from "../../ai/references";

function provider(job: Job) {
  const p = getProvider(job.provider);
  if (!p) throw new AIError("NOT_CONFIGURED", `Proveedor desconocido: ${job.provider}`);
  return p;
}

/** Imágenes por petición al proveedor; las cantidades mayores se piden por tandas. */
export const IMAGE_BATCH = 4;

export async function handleImageGenerate(job: Job, progress: (msg: string) => void = () => {}): Promise<string[]> {
  const input = imageGenerateInput.parse(job.input);
  const p = provider(job);
  if (!p.image) throw new AIError("UNSUPPORTED", "El proveedor no genera imágenes");
  // Las imágenes de referencia se analizan con IA de visión y sus ideas se suman al prompt.
  const notes = await referenceNotes(job.userId, input.referenceAssetIds, progress);
  const prompt = withReferences(input.prompt, notes, 4000);
  const ids: string[] = [];
  for (let done = 0; done < input.count; ) {
    const n = Math.min(IMAGE_BATCH, input.count - done);
    if (input.count > IMAGE_BATCH) progress(`Generando imágenes ${done + 1}–${done + n} de ${input.count}…`);
    let images;
    try {
      // Con semilla fija, cada tanda usa otra semilla para no repetir las mismas imágenes.
      const seed = input.seed !== undefined ? (input.seed + done) % 4294967296 : undefined;
      images = await p.image.generate({ ...input, prompt, count: n, seed });
    } catch (e) {
      // Si ya se guardaron imágenes, se entregan las conseguidas en lugar de perderlas.
      if (ids.length) break;
      throw e;
    }
    if (!images.length) break;
    ids.push(...(await saveGenerated(job, { ...input, prompt }, images, done)));
    done += n;
  }
  return ids;
}

async function saveGenerated(job: Job, input: ReturnType<typeof imageGenerateInput.parse>, images: { data: Buffer }[], offset: number): Promise<string[]> {
  const ids: string[] = [];
  for (const [j, img] of images.entries()) {
    const i = offset + j;
    // Todo resultado externo se valida y re-codifica igual que una subida.
    const clean = await sanitizeImage(img.data, 100 * 1024 * 1024);
    const asset = await createAsset({
      userId: job.userId,
      projectId: job.projectId,
      jobId: job.id,
      data: clean.data,
      mimeType: clean.mime,
      source: "GENERATED",
      title: `${input.originalPrompt ?? input.prompt}`.slice(0, 80),
      prompt: input.prompt,
      provider: job.provider,
      model: job.model,
      metadata: { aspectRatio: input.aspectRatio, styleId: input.styleId ?? null, referenceAssetIds: input.referenceAssetIds ?? [], negativePrompt: input.negativePrompt ?? null, index: i, seed: input.seed ?? null },
    });
    ids.push(asset.id);
  }
  return ids;
}

export async function handleImageEdit(job: Job): Promise<string[]> {
  const input = imageEditInput.parse(job.input);
  const p = provider(job);
  if (!p.imageEdit) throw new AIError("UNSUPPORTED", "El proveedor no edita imágenes");
  const source = await db.asset.findFirst({ where: { id: input.assetId, userId: job.userId } });
  if (!source) throw new AIError("INVALID_REQUEST", "La imagen original ya no existe");
  const data = await readAsset(source);
  let mask: Buffer | undefined;
  if (input.maskKey) mask = await storage().get(input.maskKey);
  {
    const result = await p.imageEdit.edit({
      operation: input.operation,
      image: { data, mime: source.mimeType },
      mask,
      prompt: input.prompt,
      searchPrompt: input.searchPrompt,
      strength: input.strength,
    });
    const clean = await sanitizeImage(result.data, 100 * 1024 * 1024);
    const asset = await createAsset({
      userId: job.userId,
      projectId: job.projectId ?? source.projectId,
      jobId: job.id,
      data: clean.data,
      mimeType: clean.mime,
      source: "EDITED",
      title: `${source.title ?? "Imagen"} · ${input.operation}`.slice(0, 80),
      prompt: input.prompt ?? source.prompt,
      provider: job.provider,
      model: job.model,
      metadata: { operation: input.operation, sourceAssetId: source.id, searchPrompt: input.searchPrompt ?? null },
    });
    return [asset.id];
  }
}
