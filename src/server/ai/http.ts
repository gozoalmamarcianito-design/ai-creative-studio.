import { AIError } from "./errors";
import { redactString } from "../logger";

const POLICY_RE = /safety|policy|moderation|nsfw|content[_ ]?filter|inappropriate/i;

/** fetch con tiempo máximo y mapeo de errores HTTP a AIError tipados. */
export async function providerFetch(provider: string, url: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs = 120_000, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const name = (e as Error).name;
    if (name === "TimeoutError" || name === "AbortError") throw new AIError("TIMEOUT", "Tiempo de espera agotado", true, provider);
    throw new AIError("PROVIDER_ERROR", `No se pudo conectar con ${provider}`, true, provider);
  }
  if (res.ok) return res;

  let detail = "";
  try {
    const text = await res.text();
    try {
      const j = JSON.parse(text);
      detail =
        j?.error?.message ?? j?.detail ?? j?.message ?? j?.failure_reason ?? (Array.isArray(j?.errors) ? j.errors.map((e: unknown) => (typeof e === "string" ? e : (e as { message?: string })?.message ?? "")).filter(Boolean).join("; ") : "") ?? "";
      if (typeof detail !== "string") detail = JSON.stringify(detail);
    } catch {
      detail = text.slice(0, 300);
    }
  } catch {
    /* sin cuerpo */
  }
  detail = redactString(detail).slice(0, 400);

  const s = res.status;
  if (s === 401 || s === 403) throw new AIError("AUTH", detail, false, provider);
  if (s === 429) throw new AIError("RATE_LIMITED", detail, true, provider);
  if (s === 402) throw new AIError("INVALID_REQUEST", detail || "Saldo insuficiente en la cuenta del proveedor", false, provider);
  if (s >= 400 && s < 500) {
    throw new AIError(POLICY_RE.test(detail) ? "CONTENT_POLICY" : "INVALID_REQUEST", detail, false, provider);
  }
  throw new AIError("PROVIDER_ERROR", detail || `HTTP ${s}`, true, provider);
}

/** Descarga un archivo generado (URL devuelta por el proveedor). */
export async function downloadMedia(provider: string, url: string, maxBytes = 200 * 1024 * 1024): Promise<{ data: Buffer; mime: string }> {
  if (!/^https?:\/\//.test(url)) throw new AIError("PROVIDER_ERROR", "URL de resultado inválida", false, provider);
  const res = await providerFetch(provider, url, { timeoutMs: 300_000 });
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new AIError("PROVIDER_ERROR", "Resultado demasiado grande", false, provider);
  const data = Buffer.from(await res.arrayBuffer());
  return { data, mime: res.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream" };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function toBlob(buf: Buffer, mime: string): Blob {
  return new Blob([new Uint8Array(buf)], { type: mime });
}
