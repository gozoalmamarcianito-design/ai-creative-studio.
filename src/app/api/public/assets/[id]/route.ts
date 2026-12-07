import { db } from "@/server/db";
import { storage } from "@/server/storage";
import { verifyAssetSignature } from "@/server/crypto";

type Ctx = { params: Promise<{ id: string }> };

/** Acceso temporal mediante URL firmada (HMAC + caducidad), p. ej. para proveedores de IA. */
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  const url = new URL(req.url);
  if (!verifyAssetSignature(id, url.searchParams.get("exp"), url.searchParams.get("sig"))) {
    return new Response("Enlace inválido o caducado", { status: 403 });
  }
  const asset = await db.asset.findUnique({ where: { id } });
  if (!asset) return new Response("No encontrado", { status: 404 });
  const body = await storage().get(asset.storageKey);
  return new Response(new Uint8Array(body), {
    headers: { "Content-Type": asset.mimeType, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
