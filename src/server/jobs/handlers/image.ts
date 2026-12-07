import type { Job } from "@prisma/client";
import { db } from "../../db";
import { createAsset, readAsset } from "../../assets";
import { storage } from "../../storage";
import { getProvider } from "../../ai/registry";
import { AIError } from "../../ai/errors";
import { imageEditInput, imageGenerateInput } from "../schemas";
import { sanitizeImage } from "../../files/validate";

function provider(job: Job) {
  const p = getProvider(job.provider);
  if (!p) throw new AIError("NOT_CONFIGURED", `Proveedor desconocido: ${job.provider}`);
  return p;
}

export async function handleImageGenerate(job: Job): Promise<string[]> {
  const input = imageGenerateInput.parse(job.input);
  const p = provider(job);
  if (!p.image) throw new AIError("UNSUPPORTED", "El proveedor no genera imágenes");
  const images = await p.image.generate(input);
  const ids: string[] = [];
  for (const [i, img] of images.entries()) {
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
      metadata: { aspectRatio: input.aspectRatio, styleId: input.styleId ?? null, negativePrompt: input.negativePrompt ?? null, index: i, seed: input.seed ?? null },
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
