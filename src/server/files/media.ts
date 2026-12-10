import sharp from "sharp";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { randomToken } from "../crypto";

export async function makeImageThumbnail(buf: Buffer): Promise<Buffer> {
  return sharp(buf, { limitInputPixels: 60_000_000 }).rotate().resize(480, 480, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
}

export async function imageSize(buf: Buffer) {
  const m = await sharp(buf).metadata();
  return { width: m.width ?? 0, height: m.height ?? 0 };
}

export type ExportFormat = "png" | "jpg" | "webp";
export async function convertImage(buf: Buffer, format: ExportFormat): Promise<{ data: Buffer; mime: string }> {
  const img = sharp(buf);
  if (format === "jpg") return { data: await img.flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer(), mime: "image/jpeg" };
  if (format === "webp") return { data: await img.webp({ quality: 92 }).toBuffer(), mime: "image/webp" };
  return { data: await img.png().toBuffer(), mime: "image/png" };
}

/** Ejecuta un binario (ffmpeg/ffprobe) sin shell, con tiempo máximo. */
export function run(cmd: string, args: string[], timeoutMs = 300_000, opts: { cwd?: string } = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], cwd: opts.cwd });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      p.kill("SIGKILL");
      reject(new Error(`${cmd} excedió el tiempo máximo`));
    }, timeoutMs);
    p.stdout.on("data", (d) => (stdout += d));
    p.stderr.on("data", (d) => {
      stderr += d;
      if (stderr.length > 20000) stderr = stderr.slice(-10000);
    });
    p.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${cmd} terminó con código ${code}: ${stderr.slice(-500)}`));
    });
  });
}

export async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `acs-${randomToken(6)}-`));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export interface VideoInfo {
  width: number;
  height: number;
  duration: number;
}

export async function probeVideo(file: string): Promise<VideoInfo> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file], 30_000);
  const j = JSON.parse(stdout);
  return { width: j.streams?.[0]?.width ?? 0, height: j.streams?.[0]?.height ?? 0, duration: Number(j.format?.duration ?? 0) };
}

/** Analiza un video en memoria y genera su miniatura. */
export async function videoInfoAndThumb(buf: Buffer): Promise<{ info: VideoInfo; thumb: Buffer }> {
  return withTempDir(async (dir) => {
    const input = path.join(dir, "in.mp4");
    const frame = path.join(dir, "frame.png");
    await fs.writeFile(input, buf);
    const info = await probeVideo(input);
    const at = Math.min(1, Math.max(0, info.duration / 3));
    await run("ffmpeg", ["-y", "-v", "error", "-ss", String(at), "-i", input, "-frames:v", "1", frame], 60_000);
    const thumb = await makeImageThumbnail(await fs.readFile(frame));
    return { info, thumb };
  });
}
