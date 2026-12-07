import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { env } from "../../env";
import { AIError } from "../errors";
import type { FlyerCopy, Media, ProviderDefinition } from "../types";
import { cleanPrompt, DESCRIBE_SYSTEM, ENHANCE_SYSTEM, FLYER_SYSTEM, parseFlyerCopy } from "../prompts";

const ID = "anthropic";
let client: Anthropic | null = null;

function getClient(): Anthropic {
  const e = env();
  if (!e.ANTHROPIC_API_KEY) throw new AIError("NOT_CONFIGURED", "Define ANTHROPIC_API_KEY en el servidor.", false, ID);
  client ??= new Anthropic({ apiKey: e.ANTHROPIC_API_KEY, baseURL: e.ANTHROPIC_BASE_URL || undefined, maxRetries: 2, timeout: 120_000 });
  return client;
}

/** Traduce los errores tipados del SDK a AIError. */
function mapError(e: unknown): never {
  if (e instanceof AIError) throw e;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AIError("AUTH", e.message, false, ID);
  if (e instanceof Anthropic.RateLimitError) throw new AIError("RATE_LIMITED", e.message, true, ID);
  if (e instanceof Anthropic.BadRequestError) throw new AIError("INVALID_REQUEST", e.message, false, ID);
  if (e instanceof Anthropic.APIConnectionTimeoutError) throw new AIError("TIMEOUT", "Tiempo agotado", true, ID);
  if (e instanceof Anthropic.APIConnectionError) throw new AIError("PROVIDER_ERROR", "No se pudo conectar con Anthropic", true, ID);
  if (e instanceof Anthropic.APIError) throw new AIError("PROVIDER_ERROR", e.message, (e.status ?? 500) >= 500, ID);
  throw new AIError("PROVIDER_ERROR", (e as Error)?.message ?? "Error desconocido", false, ID);
}

async function ask(system: string, content: Anthropic.ContentBlockParam[] | string): Promise<string> {
  try {
    const response = await getClient().beta.messages.create({
      model: env().ANTHROPIC_MODEL,
      max_tokens: 4000,
      system,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: content as Anthropic.Beta.BetaContentBlockParam[] | string }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    if (response.stop_reason === "refusal") throw new AIError("CONTENT_POLICY", "El modelo rechazó la solicitud", false, ID);
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) throw new AIError("PROVIDER_ERROR", "Respuesta vacía", true, ID);
    return text;
  } catch (e) {
    mapError(e);
  }
}

/** Claude acepta imágenes de hasta ~8000px; se reduce para ahorrar tokens. */
async function toImageBlock(image: Media): Promise<Anthropic.ImageBlockParam> {
  const data = await sharp(image.data).resize(1568, 1568, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return { type: "image", source: { type: "base64", media_type: "image/jpeg", data: data.toString("base64") } };
}

export const anthropicProvider: ProviderDefinition = {
  id: ID,
  name: "Anthropic Claude",
  description: "Mejora de prompts, análisis multimodal de imágenes y redacción de textos para flyers.",
  envKeys: ["ANTHROPIC_API_KEY"],
  docsUrl: "https://platform.claude.com/settings/keys",
  isConfigured: () => !!env().ANTHROPIC_API_KEY,
  model: () => env().ANTHROPIC_MODEL,

  text: {
    async enhancePrompt(prompt, opts) {
      return cleanPrompt(await ask(ENHANCE_SYSTEM(opts.target, opts.style), prompt));
    },
    async describeImage(image, question) {
      return ask(DESCRIBE_SYSTEM, [await toImageBlock(image), { type: "text", text: question || "Describe esta imagen." }]);
    },
    async flyerCopy(brief, tone): Promise<FlyerCopy> {
      return parseFlyerCopy(await ask(FLYER_SYSTEM, `Tono: ${tone}\nDescripción: ${brief}`));
    },
  },
};
