import type { Job } from "@prisma/client";
import { promises as fs, existsSync } from "fs";
import path from "path";
import sharp from "sharp";
import { db } from "../../db";
import { createAsset, readAsset } from "../../assets";
import { getProvider } from "../../ai/registry";
import { AIError } from "../../ai/errors";
import { signAssetUrl } from "../../crypto";
import { assertVideo } from "../../files/validate";
import { run, withTempDir } from "../../files/media";
import { VIDEO_RESOLUTIONS } from "@/lib/constants";
import { slideshowInput, videoGenerateInput, type SlideshowInput } from "../schemas";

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
  const out = await p.video.generateVideo({ prompt: input.prompt, image, aspectRatio: input.aspectRatio, durationSec: input.durationSec }, progress);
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

const FONT =
  process.env.FONT_FILE ??
  (process.platform === "win32" ? "C:/Windows/Fonts/arialbd.ttf" : "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf");

/**
 * Escapa una ruta para un filtro de ffmpeg (sin comillas alrededor). Aplica los dos
 * niveles que exige ffmpeg: valor de opción (\\ ' :) y grafo de filtros (\\ ' [ ] , ;).
 * Necesario en Windows (C:\\Users\\…) y con nombres de usuario con apóstrofo.
 */
export function ffmpegFilterPath(p: string): string {
  return p
    .replace(/\\/g, "/")
    .replace(/[\\':]/g, "\\$&")
    .replace(/[\\'\[\],;]/g, "\\$&");
}

/** Prepara cada imagen al tamaño del video: fondo desenfocado + imagen completa centrada. */
async function prepareFrame(buf: Buffer, w: number, h: number, scale: number): Promise<Buffer> {
  const W = Math.round(w * scale);
  const H = Math.round(h * scale);
  const bg = await sharp(buf).resize(W, H, { fit: "cover" }).blur(30).modulate({ brightness: 0.6 }).toBuffer();
  const fg = await sharp(buf).resize(W, H, { fit: "inside" }).toBuffer();
  return sharp(bg).composite([{ input: fg, gravity: "center" }]).png().toBuffer();
}

/** Construye los argumentos de ffmpeg para el video presentación (función pura, testeable). */
export function buildSlideshowArgs(opts: SlideshowInput & { files: string[]; out: string; titleFile?: string }): string[] {
  const { w, h } = VIDEO_RESOLUTIONS[opts.aspectRatio];
  const n = opts.files.length;
  const D = opts.secondsPerImage;
  const useXfade = opts.transition !== "none" && n > 1;
  const T = useXfade ? Math.min(opts.transitionSec, D / 2) : 0;
  const frames = Math.round(D * opts.fps);
  const args: string[] = ["-y", "-v", "error"];
  for (const f of opts.files) {
    if (opts.kenBurns) args.push("-i", f);
    else args.push("-loop", "1", "-t", String(D), "-framerate", String(opts.fps), "-i", f);
  }
  const filters: string[] = [];
  opts.files.forEach((_, i) => {
    const zoomIn = i % 2 === 0;
    const kb = opts.kenBurns
      ? `zoompan=z='${zoomIn ? "min(1+0.12*on/" + frames + ",1.12)" : "max(1.12-0.12*on/" + frames + ",1)"}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${opts.fps},`
      : `scale=${w}:${h},`;
    filters.push(`[${i}:v]${kb}setsar=1,format=yuv420p,trim=duration=${D},setpts=PTS-STARTPTS[v${i}]`);
  });
  let last = "v0";
  if (useXfade) {
    let offset = 0;
    for (let i = 1; i < n; i++) {
      offset += D - T;
      const label = `x${i}`;
      filters.push(`[${last}][v${i}]xfade=transition=${opts.transition}:duration=${T.toFixed(2)}:offset=${offset.toFixed(2)}[${label}]`);
      last = label;
    }
  } else if (n > 1) {
    filters.push(`${opts.files.map((_, i) => `[v${i}]`).join("")}concat=n=${n}:v=1:a=0[cat]`);
    last = "cat";
  }
  if (opts.titleFile) {
    filters.push(
      `[${last}]drawtext=fontfile=${ffmpegFilterPath(FONT)}:textfile=${ffmpegFilterPath(opts.titleFile)}:fontcolor=white:fontsize=${Math.round(h / 12)}:box=1:boxcolor=black@0.45:boxborderw=${Math.round(h / 40)}:x=(w-text_w)/2:y=h*0.78:alpha='if(lt(t,0.4),t/0.4,if(lt(t,3),1,if(lt(t,3.6),(3.6-t)/0.6,0)))'[titled]`,
    );
    last = "titled";
  }
  args.push("-filter_complex", filters.join(";"), "-map", `[${last}]`);
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-r", String(opts.fps), "-movflags", "+faststart", opts.out);
  return args;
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
    const out = path.join(dir, "out.mp4");
    progress("Renderizando video con ffmpeg…");
    await run("ffmpeg", buildSlideshowArgs({ ...input, files: files.map((f) => f), out, titleFile }), 10 * 60_000);
    return fs.readFile(out);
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
