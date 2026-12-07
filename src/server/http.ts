import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type output } from "zod";
import { logger } from "./logger";

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: unknown) => new AppError(400, "BAD_REQUEST", msg, details);
export const unauthorized = (msg = "Debes iniciar sesión") => new AppError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "No tienes permiso para esta acción") => new AppError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Recurso no encontrado") => new AppError(404, "NOT_FOUND", msg);
export const tooMany = (msg: string, retryAfter?: number) =>
  new AppError(429, "RATE_LIMITED", msg, retryAfter ? { retryAfter } : undefined);

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

/** Convierte cualquier error en una respuesta JSON segura (sin trazas internas). */
export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    const headers: Record<string, string> = {};
    const ra = (err.details as { retryAfter?: number } | undefined)?.retryAfter;
    if (ra) headers["Retry-After"] = String(ra);
    return NextResponse.json({ error: { code: err.code, message: err.message, details: err.details } }, { status: err.status, headers });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "VALIDATION", message: "Datos inválidos", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } },
      { status: 400 },
    );
  }
  logger.error("Unhandled error", { err });
  return NextResponse.json({ error: { code: "INTERNAL", message: "Error interno del servidor" } }, { status: 500 });
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;
/** Envuelve un route handler con manejo uniforme de errores. */
export function route<C = { params: Promise<Record<string, string>> }>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function parseJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<output<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("El cuerpo de la petición debe ser JSON válido");
  }
  return schema.parse(body);
}

/**
 * IP del cliente para límites de uso. La cabecera X-Forwarded-For puede
 * falsificarla el cliente, así que se toma la entrada añadida por el proxy
 * de confianza más cercano: la N-ésima empezando por la derecha, donde N es
 * TRUSTED_PROXY_HOPS (1 por defecto: un único nginx/Caddy delante).
 * En producción el proxy debe estar configurado para añadir la IP real.
 */
export function clientIp(req: Request): string {
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS ?? 1) || 1);
  const list = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ip = list.length ? list[Math.max(0, list.length - hops)] : req.headers.get("x-real-ip");
  return (ip ?? "local").slice(0, 64);
}
