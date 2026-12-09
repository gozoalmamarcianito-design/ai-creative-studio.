import { z } from "zod";

/**
 * Variables de entorno del servidor. Se validan una sola vez.
 * Ninguna de estas variables llega al navegador.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_SECRET: z.string().min(16, "APP_SECRET debe tener al menos 16 caracteres"),
  DATABASE_URL: z.string().min(1),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_DIR: z.string().default("./storage"),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z.string().default("true"),

  WORKER_MODE: z.enum(["embedded", "external"]).default("embedded"),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().default("https://api.openai.com/v1"),
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-1"),
  OPENAI_TEXT_MODEL: z.string().default("gpt-4o-mini"),

  STABILITY_API_KEY: z.string().optional(),
  STABILITY_BASE_URL: z.string().default("https://api.stability.ai"),

  REPLICATE_API_TOKEN: z.string().optional(),
  REPLICATE_BASE_URL: z.string().default("https://api.replicate.com/v1"),
  REPLICATE_IMAGE_MODEL: z.string().default("black-forest-labs/flux-schnell"),
  REPLICATE_VIDEO_MODEL: z.string().default("minimax/video-01"),

  LUMA_API_KEY: z.string().optional(),
  LUMA_BASE_URL: z.string().default("https://api.lumalabs.ai/dream-machine/v1"),
  LUMA_VIDEO_MODEL: z.string().default("ray-2"),

  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_BASE_URL: z.string().default("https://api.cloudflare.com/client/v4"),

  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  ANTHROPIC_BASE_URL: z.string().optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default("AI Creative Studio <no-reply@example.com>"),
});

type Env = z.infer<typeof schema>;
let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  // Las cadenas vacías se tratan como "no definidas".
  const raw = Object.fromEntries(
    Object.entries(process.env).filter(([, v]) => v !== undefined && v !== ""),
  );
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuración de entorno inválida: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const isProd = () => env().NODE_ENV === "production";
