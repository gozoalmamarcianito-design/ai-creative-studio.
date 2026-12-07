import { AppError } from "../http";
import { audit } from "../audit";
import { logger } from "../logger";
import { AIError, userMessage } from "./errors";
import { sleep } from "./http";
import type { ProviderDefinition, TextProvider } from "./types";

const STATUS: Record<string, number> = {
  NOT_CONFIGURED: 503,
  AUTH: 502,
  RATE_LIMITED: 429,
  CONTENT_POLICY: 422,
  INVALID_REQUEST: 422,
  UNSUPPORTED: 400,
  TIMEOUT: 504,
  PROVIDER_ERROR: 502,
};

export function toAppError(e: unknown): never {
  if (e instanceof AIError) throw new AppError(STATUS[e.code] ?? 502, `AI_${e.code}`, userMessage(e));
  throw e;
}

/**
 * Ejecuta una operación de texto/visión síncrona con un reintento ante
 * errores transitorios, y la registra en el log de generaciones.
 */
export async function runText<T>(provider: ProviderDefinition, fn: (t: TextProvider) => Promise<T>, userId: string, action: string): Promise<T> {
  if (!provider.text) throw new AppError(400, "UNSUPPORTED", "El proveedor no ofrece funciones de texto");
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await fn(provider.text);
      await audit(`ai.${action}`, { userId, metadata: { provider: provider.id, ms: Date.now() - started, ok: true } });
      return result;
    } catch (e) {
      if (e instanceof AIError && e.retryable && attempt < 2) {
        await sleep(1500);
        continue;
      }
      logger.warn("Operación de texto fallida", { action, provider: provider.id, err: e });
      await audit(`ai.${action}`, { userId, metadata: { provider: provider.id, ms: Date.now() - started, ok: false, code: e instanceof AIError ? e.code : "INTERNAL" } });
      toAppError(e);
    }
  }
}
