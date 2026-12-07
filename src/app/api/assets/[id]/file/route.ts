import { route, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { getOwnedAsset } from "@/server/assets";
import { storage } from "@/server/storage";
import { convertImage, type ExportFormat } from "@/server/files/media";

type Ctx = { params: Promise<{ id: string }> };

function safeName(s: string) {
  return s.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ _-]/g, "").trim().slice(0, 60) || "archivo";
}

/** Sirve archivos privados sólo a su propietario. Admite miniatura, descarga y conversión. */
export const GET = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const asset = await getOwnedAsset(user.id, (await params).id);
  const url = new URL(req.url);
  const thumb = url.searchParams.get("thumb") === "1";
  const download = url.searchParams.get("download") === "1";
  const format = url.searchParams.get("format") as ExportFormat | null;

  let body: Buffer;
  let mime = asset.mimeType;
  let ext = asset.storageKey.split(".").pop() ?? "bin";
  if (thumb && asset.thumbKey) {
    body = await storage().get(asset.thumbKey);
    mime = "image/webp";
  } else {
    body = await storage().get(asset.storageKey);
    if (format) {
      if (asset.kind !== "IMAGE" || !["png", "jpg", "webp"].includes(format)) throw badRequest("Formato de conversión no válido");
      const c = await convertImage(body, format);
      body = c.data;
      mime = c.mime;
      ext = format;
    }
  }
  const headers: Record<string, string> = {
    "Content-Type": mime,
    "Content-Length": String(body.length),
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  };
  if (download) {
    const name = `${safeName(asset.title ?? asset.kind.toLowerCase())}.${ext}`;
    headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`;
  }
  // Soporte básico de Range para reproducir/buscar en videos.
  const range = req.headers.get("range");
  if (range && asset.kind === "VIDEO" && !thumb) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), body.length - 1) : body.length - 1;
      if (start <= end && start < body.length) {
        const chunk = body.subarray(start, end + 1);
        return new Response(new Uint8Array(chunk), {
          status: 206,
          headers: { ...headers, "Content-Length": String(chunk.length), "Content-Range": `bytes ${start}-${end}/${body.length}`, "Accept-Ranges": "bytes" },
        });
      }
    }
  }
  return new Response(new Uint8Array(body), { headers: { ...headers, "Accept-Ranges": "bytes" } });
});
