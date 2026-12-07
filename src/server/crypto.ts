import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { env } from "./env";

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function hmac(data: string): string {
  return createHmac("sha256", env().APP_SECRET).update(data).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** URL firmada y temporal para un recurso (p. ej. que un proveedor de IA descargue una imagen). */
export function signAssetUrl(assetId: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = hmac(`${assetId}.${exp}`);
  return `${env().APP_URL}/api/public/assets/${assetId}?exp=${exp}&sig=${sig}`;
}

export function verifyAssetSignature(assetId: string, exp: string | null, sig: string | null): boolean {
  if (!exp || !sig) return false;
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Date.now() / 1000) return false;
  return safeEqual(hmac(`${assetId}.${e}`), sig);
}
