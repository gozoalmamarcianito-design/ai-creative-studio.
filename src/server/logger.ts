/**
 * Logger estructurado que elimina datos sensibles antes de escribir.
 * Nunca registra contraseñas, tokens, claves API ni correos completos.
 */
const SENSITIVE_KEYS = /pass(word)?|token|secret|api[-_]?key|authorization|cookie|session|b64|base64|data_?url/i;
const PATTERNS: [RegExp, string][] = [
  [/sk-[A-Za-z0-9_-]{10,}/g, "sk-***"],
  [/r8_[A-Za-z0-9]{10,}/g, "r8_***"],
  [/cfut_[A-Za-z0-9_-]{10,}/g, "cfut_***"],
  [/sk-ant-[A-Za-z0-9_-]{10,}/g, "sk-ant-***"],
  [/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer ***"],
  [/([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, "$1***@$2"],
];

export function redactString(s: string): string {
  let out = s;
  for (const [re, rep] of PATTERNS) out = out.replace(re, rep);
  return out.length > 2000 ? out.slice(0, 2000) + "…" : out;
}

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[…]";
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
  if (value instanceof Error) return { name: value.name, message: redactString(value.message) };
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEYS.test(k) ? "[REDACTED]" : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

type Level = "debug" | "info" | "warn" | "error";
function write(level: Level, msg: string, meta?: Record<string, unknown>) {
  if (level === "debug" && process.env.NODE_ENV === "production") return;
  const line = JSON.stringify({ t: new Date().toISOString(), level, msg: redactString(msg), ...(meta ? (redact(meta) as object) : {}) });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export const logger = {
  debug: (m: string, meta?: Record<string, unknown>) => write("debug", m, meta),
  info: (m: string, meta?: Record<string, unknown>) => write("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => write("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => write("error", m, meta),
};
