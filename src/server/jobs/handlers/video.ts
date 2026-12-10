import type { Job } from "@prisma/client";
import { promises as fs, existsSync } from "fs";
import path from "path";
import { db } from "../../db";
import { createAsset, readAsset } from "../../assets";
import { getProvider } from "../../ai/registry";
import { AIError } from "../../ai/errors";
import { signAssetUrl } from "../../crypto";
import { assertVideo } from "../../files/validate";
import { run, withTempDir } from "../../files/media";
import { VIDEO_RESOLUTIONS } from "@/lib/constants";
import { slideshowInput, videoGenerateInput } from "../schemas";
import { FONT, buildSlideshowArgs, prepareFrame } from "../../files/slideshow";
import { referenceNotes, withReferences } from "../../ai/references";

export { buildSlideshowArgs, ffmpegFilterPath } from "../../files/slideshow";

type Progress = (msg: string) => void;

export async function handleVideoGenerate(job: Job, progress: Progress): Promise<string[]> {
  const input = videoGenerateInput.parse(job.input);
  const p = getProvider(job.provider);
  if (!p?.video) throw new AIError("UNSUPPORTED", "El proveedor no genera video");
  let image: { data: Buffer; mime: string; signedUrl?: string } | undefined;
  if (input.assetId) {
    const a = await db.asset.findFirst({ where: { id: input.assetId, userId: job.userId, kind: "IMAGE" } });
    if (!a) throw new AIError("INVALID_REQUEST", "La imagen de referencia ya no existe");
    image = { data: await readAsset(a), mime: a.mimeType, signedUrl: signAssetUrl(a.id, 3600) };
  }
  const notes = await referenceNotes(job.userId, input.referenceAssetIds, progress);
  const prompt = withReferences(input.prompt, notes, 2000);
  const out = await p.video.generateVideo({ prompt, image, aspectRatio: input.aspectRatio, durationSec: input.durationSec }, progress);
  progress("Guardando video…");
  const mime = assertVideo(out.data, 500 * 1024 * 1024);
  const asset = await createAsset({
    userId: job.userId,
    projectId: job.projectId,
    jobId: job.id,
    data: out.data,
    mimeType: mime,
    source: "VIDEO",
    title: input.prompt.slice(0, 80),
    prompt: input.prompt,
    provider: job.provider,
    model: job.model,
    metadata: { aspectRatio: input.aspectRatio, sourceAssetId: input.assetId ?? null },
  });
  return [asset.id];
}

export async function handleSlideshow(job: Job, progress: Progress): Promise<string[]> {
  const input = slideshowInput.parse(job.input);
  const assets = await db.asset.findMany({ where: { id: { in: input.assetIds }, userId: job.userId, kind: "IMAGE" } });
  const ordered = input.assetIds.map((id) => assets.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
  if (!ordered.length) throw new AIError("INVALID_REQUEST", "Ninguna de las imágenes seleccionadas está disponible");
  const { w, h } = VIDEO_RESOLUTIONS[input.aspectRatio];

  const video = await withTempDir(async (dir) => {
    const files: string[] = [];
    for (const [i, a] of ordered.entries()) {
      progress(`Preparando imagen ${i + 1} de ${ordered.length}…`);
      const f = path.join(dir, `img${String(i).padStart(3, "0")}.png`);
      await fs.writeFile(f, await prepareFrame(await readAsset(a), w, h, input.kenBurns ? 1.5 : 1));
      files.push(f);
    }
    let titleFile: string | undefined;
    if (input.title && existsSync(FONT)) {
      titleFile = path.join(dir, "title.txt");
      await fs.writeFile(titleFile, input.title.replace(/[\r\n]+/g, " "));
    }
    progress("Renderizando video con ffmpeg…");
    // Rutas relativas a la carpeta temporal: mantiene la línea de comandos corta (límite de Windows).
    const rel = (f: string) => path.basename(f);
    await run("ffmpeg", buildSlideshowArgs({ ...input, files: files.map(rel), out: "out.mp4", titleFile: titleFile && rel(titleFile) }), 15 * 60_000, { cwd: dir });
    return fs.readFile(path.join(dir, "out.mp4"));
  });

  progress("Guardando video…");
  const asset = await createAsset({
    userId: job.userId,
    projectId: job.projectId,
    jobId: job.id,
    data: video,
    mimeType: "video/mp4",
    source: "VIDEO",
    title: input.title || `Presentación de ${ordered.length} imágenes`,
    provider: "local",
    model: "ffmpeg",
    metadata: { slideshow: { count: ordered.length, transition: input.transition, secondsPerImage: input.secondsPerImage, kenBurns: input.kenBurns } },
  });
  return [asset.id];
}
