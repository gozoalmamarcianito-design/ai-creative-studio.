"use client";

/** Cliente HTTP del navegador para la API interna. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

async function handle<T>(res: Response): Promise<T> {
  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    if (ct.includes("application/json")) {
      const j = await res.json().catch(() => null);
      const err = j?.error;
      let msg = err?.message ?? `Error ${res.status}`;
      if (err?.code === "VALIDATION" && Array.isArray(err.details) && err.details[0]?.message) msg = err.details[0].message;
      throw new ApiError(res.status, err?.code ?? "HTTP", msg, err?.details);
    }
    throw new ApiError(res.status, "HTTP", `Error ${res.status}`);
  }
  if (ct.includes("application/json")) return res.json();
  return res as unknown as T;
}

export const api = {
  get: <T>(url: string) => fetch(url, { cache: "no-store" }).then((r) => handle<T>(r)),
  post: <T>(url: string, body?: unknown) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }).then((r) => handle<T>(r)),
  put: <T>(url: string, body: unknown) =>
    fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => handle<T>(r)),
  patch: <T>(url: string, body: unknown) =>
    fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => handle<T>(r)),
  del: <T>(url: string, body?: unknown) =>
    fetch(url, { method: "DELETE", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined }).then((r) => handle<T>(r)),
  form: <T>(url: string, form: FormData) => fetch(url, { method: "POST", body: form }).then((r) => handle<T>(r)),
};

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Ha ocurrido un error inesperado";
}

/** Descarga un archivo desde una respuesta POST (p. ej. exportación de flyers). */
export async function downloadFromPost(url: string, body: unknown, filename: string) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) await handle(res);
  const blob = await res.blob();
  triggerDownload(URL.createObjectURL(blob), filename);
}

export function triggerDownload(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (href.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(href), 5000);
}

export { formatBytes, formatDate } from "./format";
