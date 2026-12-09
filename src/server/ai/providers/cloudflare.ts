import sharp from "sharp";
import { env } from "../../env";
import { AIError } from "../errors";
import { providerFetch } from "../http";
import type { AspectRatio, EditOperation } from "@/lib/constants";
import type { FlyerCopy, Media, ProviderDefinition } from "../types";
import { DESCRIBE_SYSTEM, ENHANCE_SYSTEM, FLYER_SYSTEM, cleanPrompt, parseFlyerCopy } from "../prompts";

/**
 * Cloudflare Workers AI (REST): tiene un cupo gratuito diario.
 * Formatos según los tipos oficiales de @cloudflare/workers-types:
 * - flux-1-schnell: { prompt, steps } → { image: base64 }
 * - stable-diffusion-v1-5-inpainting: { prompt, image: number[], mask: number[], ... } → imagen binaria
 * - llama (mensajes): { messages, max_tokens } → { response }
 * - llava (imagen→texto): { image: number[], prompt, max_tokens } → { description }
 */
const ID = "cloudflare";
export const CF_MODELS = {
  image: "@cf/black-forest-labs/flux-1-schnell",
  inpaint: "@cf/runwayml/stable-diffusion-v1-5-inpainting",
  text: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  vision: "@cf/llava-hf/llava-1.5-7b-hf",
};

function creds() {
  const e = env();
  if (!e.CLOUDFLARE_ACCOUNT_ID || !e.CLOUDFLARE_API_TOKEN) {
    throw new AIError("NOT_CONFIGURED", "Define CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN en el servidor.", false, ID);
  }
  return { account: e.CLOUDFLARE_ACCOUNT_ID.trim(), token: e.CLOUDFLARE_API_TOKEN.trim() };
}

/** Ejecuta un modelo. Devuelve el JSON `result` o, si el modelo responde con una imagen, sus bytes. */
async function runModel(model: string, input: Record<string, unknown>, timeoutMs = 120_000): Promise<{ json?: Record<string, unknown>; bytes?: Media }> {
  const { account, token } = creds();
  const base = env().CLOUDFLARE_BASE_URL.replace(/\/$/, "");
  const res = await providerFetch(ID, `${base}/accounts/${encodeURIComponent(account)}/ai/run/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
    timeoutMs,
  });
  const type = res.headers.get("content-type") ?? "";
  if (type.startsWith("image/")) return { bytes: { data: Buffer.from(await res.arrayBuffer()), mime: type.split(";")[0] } };
  const j = (await res.json()) as { success?: boolean; result?: Record<string, unknown>; errors?: { message?: string }[] };
  if (j.success === false || !j.result) {
    const msg = (j.errors ?? []).map((e) => e?.message).filter(Boolean).join("; ") || "Respuesta inválida de Workers AI";
    throw new AIError(/nsfw|safety|policy/i.test(msg) ? "CONTENT_POLICY" : "PROVIDER_ERROR", msg, false, ID);
  }
  return { json: j.result };
}

const RATIO: Record<AspectRatio, number> = { "1:1": 1, "16:9": 16 / 9, "9:16": 9 / 16, "4:3": 4 / 3, "3:4": 3 / 4, "3:2": 3 / 2, "2:3": 2 / 3 };

/** FLUX schnell genera 1024×1024: se recorta al centro al formato pedido. */
async function toAspect(png: Buffer, ar: AspectRatio): Promise<Buffer> {
  const r = RATIO[ar];
  if (r === 1) return sharp(png).png().toBuffer();
  const meta = await sharp(png).metadata();
  const side = Math.min(meta.width ?? 1024, meta.height ?? 1024);
  const w = r > 1 ? side : Math.round(side * r);
  const h = r > 1 ? Math.round(side / r) : side;
  return sharp(png).resize(w, h, { fit: "cover", position: "centre" }).png().toBuffer();
}

/** Dimensiones múltiplos de 8, lado mayor ≤ 768 (Stable Diffusion 1.5). */
function sdSize(w: number, h: number) {
  const s = Math.min(1, 768 / Math.max(w, h));
  const r8 = (n: number) => Math.max(64, Math.round((n * s) / 8) * 8);
  return { width: r8(w), height: r8(h) };
}

async function chat(system: string, user: string, maxTokens = 700): Promise<string> {
  const { json } = await runModel(CF_MODELS.text, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    max_tokens: maxTokens,
  });
  const text = typeof json?.response === "string" ? json.response.trim() : "";
  if (!text) throw new AIError("PROVIDER_ERROR", "Respuesta vacía", true, ID);
  return text;
}

const editOperations: EditOperation[] = ["inpaint"];

export const cloudflareProvider: ProviderDefinition = {
  id: ID,
  name: "Cloudflare Workers AI",
  description: "Cupo gratuito diario: imágenes con FLUX schnell, relleno con IA (inpainting) y textos con Llama.",
  envKeys: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"],
  docsUrl: "https://dash.cloudflare.com/profile/api-tokens",
  isConfigured: () => !!(env().CLOUDFLARE_ACCOUNT_ID && env().CLOUDFLARE_API_TOKEN),
  model: (cap) => (cap === "imageGenerate" ? "flux-1-schnell" : cap === "imageEdit" ? "sd-1.5-inpainting" : cap === "text" ? "llama-3.3-70b" : undefined),

  image: {
    async generate(req) {
      const steps = req.quality === "high" ? 8 : req.quality === "low" ? 4 : 6;
      const prompt = req.negativePrompt ? `${req.prompt}. Avoid: ${req.negativePrompt}` : req.prompt;
      const out: Media[] = [];
      for (let i = 0; i < req.count; i++) {
        const { json } = await runModel(CF_MODELS.image, { prompt, steps });
        const b64 = typeof json?.image === "string" ? json.image : "";
        if (!b64) throw new AIError("PROVIDER_ERROR", "La respuesta no contiene la imagen", true, ID);
        out.push({ data: await toAspect(Buffer.from(b64, "base64"), req.aspectRatio), mime: "image/png" });
      }
      return out;
    },
  },

  imageEdit: {
    editOperations,
    async edit(req) {
      if (req.operation !== "inpaint") throw new AIError("UNSUPPORTED", "Cloudflare sólo admite rellenar zonas (inpainting).", false, ID);
      if (!req.mask) throw new AIError("INVALID_REQUEST", "Pinta la zona a modificar.", false, ID);
      if (!req.prompt) throw new AIError("INVALID_REQUEST", "Describe qué quieres en la zona pintada.", false, ID);
      const meta = await sharp(req.image.data).metadata();
      const W = meta.width ?? 512;
      const H = meta.height ?? 512;
      const { width, height } = sdSize(W, H);
      const image = await sharp(req.image.data).resize(width, height, { fit: "fill" }).png().toBuffer();
      const mask = await sharp(req.mask).resize(width, height, { fit: "fill" }).greyscale().png().toBuffer();
      const { bytes, json } = await runModel(CF_MODELS.inpaint, {
        prompt: req.prompt,
        image: [...image],
        mask: [...mask],
        width,
        height,
        num_steps: 20,
        strength: 1,
        guidance: 7.5,
      });
      let data = bytes?.data;
      if (!data && typeof json?.image === "string") data = Buffer.from(json.image, "base64");
      if (!data) throw new AIError("PROVIDER_ERROR", "La respuesta no contiene la imagen", true, ID);
      // Volver al tamaño original y conservar intacta la zona no pintada.
      const edited = await sharp(data).resize(W, H, { fit: "fill" }).removeAlpha().png().toBuffer();
      const alpha = await sharp(req.mask).resize(W, H, { fit: "fill" }).greyscale().raw().toBuffer();
      const editedMasked = await sharp(edited).joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
      const result = await sharp(req.image.data).removeAlpha().composite([{ input: editedMasked }]).png().toBuffer();
      return { data: result, mime: "image/png" };
    },
  },

  text: {
    async enhancePrompt(prompt, opts) {
      return cleanPrompt(await chat(ENHANCE_SYSTEM(opts.target, opts.style), prompt, 400));
    },
    async describeImage(image, question) {
      const jpg = await sharp(image.data).resize(768, 768, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      const { json } = await runModel(CF_MODELS.vision, {
        image: [...jpg],
        prompt: `${DESCRIBE_SYSTEM}\n\n${question || "Describe esta imagen."}\nResponde en español.`,
        max_tokens: 512,
      });
      const text = typeof json?.description === "string" ? json.description.trim() : "";
      if (!text) throw new AIError("PROVIDER_ERROR", "Respuesta vacía", true, ID);
      return text;
    },
    async flyerCopy(brief, tone): Promise<FlyerCopy> {
      return parseFlyerCopy(await chat(`${FLYER_SYSTEM}\nResponde únicamente con el objeto JSON.`, `Tono: ${tone}\nDescripción: ${brief}`));
    },
  },
};
