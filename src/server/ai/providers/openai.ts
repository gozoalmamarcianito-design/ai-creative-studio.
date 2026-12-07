import sharp from "sharp";
import { env } from "../../env";
import { AIError } from "../errors";
import { downloadMedia, providerFetch, toBlob } from "../http";
import type { AspectRatio, EditOperation } from "@/lib/constants";
import type { FlyerCopy, ImageEditRequest, ImageGenRequest, Media, ProviderDefinition } from "../types";
import { DESCRIBE_SYSTEM, ENHANCE_SYSTEM, FLYER_SYSTEM, parseFlyerCopy } from "../prompts";

const ID = "openai";

function key() {
  const k = env().OPENAI_API_KEY;
  if (!k) throw new AIError("NOT_CONFIGURED", "Define OPENAI_API_KEY en el servidor.", false, ID);
  return k;
}
const base = () => env().OPENAI_BASE_URL.replace(/\/$/, "");

function sizeFor(ar: AspectRatio): string {
  if (ar === "1:1") return "1024x1024";
  if (ar === "16:9" || ar === "4:3" || ar === "3:2") return "1536x1024";
  return "1024x1536";
}

async function parseImages(res: Response): Promise<Media[]> {
  const j = (await res.json()) as { data?: { b64_json?: string; url?: string }[] };
  const out: Media[] = [];
  for (const d of j.data ?? []) {
    if (d.b64_json) out.push({ data: Buffer.from(d.b64_json, "base64"), mime: "image/png" });
    else if (d.url) out.push(await downloadMedia(ID, d.url));
  }
  if (!out.length) throw new AIError("PROVIDER_ERROR", "La respuesta no contiene imágenes", true, ID);
  return out;
}

/** OpenAI usa máscaras con transparencia: zona transparente = zona a editar. */
async function toOpenAIMask(mask: Buffer, width: number, height: number): Promise<Buffer> {
  const gray = await sharp(mask).resize(width, height, { fit: "fill" }).greyscale().negate().raw().toBuffer();
  return sharp({ create: { width, height, channels: 3, background: "#000000" } })
    .joinChannel(gray, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
}

const editOperations: EditOperation[] = ["inpaint", "restyle", "variation"];

async function chat(system: string, user: unknown, json = false): Promise<string> {
  const res = await providerFetch(ID, `${base()}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: env().OPENAI_TEXT_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      ...(json ? { response_format: { type: "json_object" } } : {}),
    }),
    timeoutMs: 90_000,
  });
  const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = j.choices?.[0]?.message?.content?.trim();
  if (!text) throw new AIError("PROVIDER_ERROR", "Respuesta vacía", true, ID);
  return text;
}

export const openaiProvider: ProviderDefinition = {
  id: ID,
  name: "OpenAI",
  description: "Generación y edición de imágenes con GPT Image; textos con modelos GPT.",
  envKeys: ["OPENAI_API_KEY"],
  docsUrl: "https://platform.openai.com/api-keys",
  isConfigured: () => !!env().OPENAI_API_KEY,
  model: (cap) => (cap === "text" ? env().OPENAI_TEXT_MODEL : env().OPENAI_IMAGE_MODEL),

  image: {
    async generate(req: ImageGenRequest) {
      const prompt = req.negativePrompt ? `${req.prompt}\n\nEvitar: ${req.negativePrompt}` : req.prompt;
      const res = await providerFetch(ID, `${base()}/images/generations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: env().OPENAI_IMAGE_MODEL,
          prompt,
          n: req.count,
          size: sizeFor(req.aspectRatio),
          quality: req.quality ?? "medium",
        }),
        timeoutMs: 240_000,
      });
      return parseImages(res);
    },
  },

  imageEdit: {
    editOperations,
    async edit(req: ImageEditRequest) {
      if (!editOperations.includes(req.operation)) throw new AIError("UNSUPPORTED", `OpenAI no soporta "${req.operation}".`, false, ID);
      const png = await sharp(req.image.data).png().toBuffer();
      const meta = await sharp(png).metadata();
      const form = new FormData();
      form.append("model", env().OPENAI_IMAGE_MODEL);
      form.append("image", toBlob(png, "image/png"), "image.png");
      let prompt = req.prompt ?? "";
      if (req.operation === "inpaint") {
        if (!req.mask) throw new AIError("INVALID_REQUEST", "Falta la máscara", false, ID);
        form.append("mask", toBlob(await toOpenAIMask(req.mask, meta.width!, meta.height!), "image/png"), "mask.png");
      }
      if (req.operation === "variation") prompt = prompt || "Create a faithful variation of this image with the same subject, composition and style.";
      if (req.operation === "restyle") prompt = `Redraw this entire image in the following style while keeping the composition: ${prompt}`;
      form.append("prompt", prompt);
      form.append("n", "1");
      const res = await providerFetch(ID, `${base()}/images/edits`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key()}` },
        body: form,
        timeoutMs: 240_000,
      });
      return (await parseImages(res))[0];
    },
  },

  text: {
    async enhancePrompt(prompt, opts) {
      return chat(ENHANCE_SYSTEM(opts.target, opts.style), prompt);
    },
    async describeImage(image, question) {
      const url = `data:${image.mime};base64,${image.data.toString("base64")}`;
      return chat(DESCRIBE_SYSTEM, [
        { type: "image_url", image_url: { url } },
        { type: "text", text: question || "Describe esta imagen." },
      ]);
    },
    async flyerCopy(brief, tone): Promise<FlyerCopy> {
      return parseFlyerCopy(await chat(FLYER_SYSTEM, `Tono: ${tone}\nDescripción: ${brief}`, true));
    },
  },
};
