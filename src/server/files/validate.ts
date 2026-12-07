import sharp from "sharp";
import { AppError } from "../http";

export type ImageMime = "image/png" | "image/jpeg" | "image/webp" | "image/gif";
export type VideoMime = "video/mp4" | "video/webm" | "video/quicktime";

/** Detecta el tipo real por los "magic bytes", ignorando la extensión o el Content-Type declarado. */
export function sniffMime(buf: Buffer): ImageMime | VideoMime | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.toString("ascii", 0, 6) === "GIF87a" || buf.toString("ascii", 0, 6) === "GIF89a") return "image/gif";
  if (buf.toString("ascii", 4, 8) === "ftyp") {
    const brand = buf.toString("ascii", 8, 12);
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "video/webm";
  return null;
}

const MAX_PIXELS = 40_000_000; // ~40 MP: protege contra "bombas de descompresión"

export interface SanitizedImage {
  data: Buffer;
  mime: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
}

/**
 * Valida y re-codifica una imagen subida. La re-codificación elimina metadatos
 * (EXIF/GPS) y cualquier contenido incrustado no gráfico.
 */
export async function sanitizeImage(buf: Buffer, maxBytes: number): Promise<SanitizedImage> {
  if (buf.length === 0) throw new AppError(400, "EMPTY_FILE", "El archivo está vacío");
  if (buf.length > maxBytes) throw new AppError(413, "FILE_TOO_LARGE", `El archivo supera el máximo de ${Math.round(maxBytes / 1048576)} MB`);
  const mime = sniffMime(buf);
  if (!mime || !mime.startsWith("image/")) {
    throw new AppError(415, "UNSUPPORTED_TYPE", "Formato no permitido. Usa PNG, JPG, WEBP o GIF.");
  }
  try {
    const img = sharp(buf, { limitInputPixels: MAX_PIXELS, animated: false, failOn: "error" }).rotate();
    const meta = await img.metadata();
    if (!meta.width || !meta.height) throw new Error("sin dimensiones");
    const outMime = mime === "image/jpeg" ? "image/jpeg" : mime === "image/webp" ? "image/webp" : "image/png";
    const pipeline =
      outMime === "image/jpeg" ? img.jpeg({ quality: 92, mozjpeg: true }) : outMime === "image/webp" ? img.webp({ quality: 92 }) : img.png({ compressionLevel: 8 });
    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
    return { data, mime: outMime, width: info.width, height: info.height };
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(422, "INVALID_IMAGE", "La imagen está dañada o no se puede procesar");
  }
}

export function assertVideo(buf: Buffer, maxBytes: number): VideoMime {
  if (buf.length > maxBytes) throw new AppError(413, "FILE_TOO_LARGE", "El video es demasiado grande");
  const mime = sniffMime(buf);
  if (!mime || !mime.startsWith("video/")) throw new AppError(415, "UNSUPPORTED_TYPE", "Formato de video no permitido");
  return mime as VideoMime;
}

/** Lee un archivo de un FormData como Buffer con validación de tamaño previa. */
export async function readFormFile(form: FormData, field: string, maxBytes: number): Promise<Buffer | null> {
  const f = form.get(field);
  if (!f || typeof f === "string") return null;
  if (f.size > maxBytes) throw new AppError(413, "FILE_TOO_LARGE", `El archivo supera el máximo de ${Math.round(maxBytes / 1048576)} MB`);
  return Buffer.from(await f.arrayBuffer());
}
