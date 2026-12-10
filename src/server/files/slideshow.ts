import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { run, withTempDir } from "./media";
import { VIDEO_RESOLUTIONS } from "@/lib/constants";
import type { SlideshowInput } from "../jobs/schemas";

export const FONT =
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
export async function prepareFrame(buf: Buffer, w: number, h: number, scale: number): Promise<Buffer> {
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

/** Renderiza un video presentación a partir de imágenes en memoria (usa ffmpeg). */
export async function renderSlideshow(
  images: Buffer[],
  opts: Omit<SlideshowInput, "assetIds" | "title">,
  onProgress?: (msg: string) => void,
): Promise<Buffer> {
  const { w, h } = VIDEO_RESOLUTIONS[opts.aspectRatio];
  return withTempDir(async (dir) => {
    const files: string[] = [];
    for (const [i, buf] of images.entries()) {
      onProgress?.(`Preparando escena ${i + 1} de ${images.length}…`);
      const f = path.join(dir, `img${String(i).padStart(3, "0")}.png`);
      await fs.writeFile(f, await prepareFrame(buf, w, h, opts.kenBurns ? 1.5 : 1));
      files.push(f);
    }
    onProgress?.("Renderizando video con ffmpeg…");
    // Rutas relativas a la carpeta temporal: mantiene la línea de comandos corta (límite de Windows).
    await run("ffmpeg", buildSlideshowArgs({ ...opts, assetIds: [], files: files.map((f) => path.basename(f)), out: "out.mp4" }), 10 * 60_000, { cwd: dir });
    return fs.readFile(path.join(dir, "out.mp4"));
  });
}
