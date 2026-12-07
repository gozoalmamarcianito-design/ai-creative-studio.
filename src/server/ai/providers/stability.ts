import sharp from "sharp";
import { env } from "../../env";
import { AIError } from "../errors";
import { providerFetch, toBlob } from "../http";
import type { EditOperation } from "@/lib/constants";
import type { ImageEditRequest, ImageGenRequest, Media, ProviderDefinition } from "../types";

const ID = "stability";

function key() {
  const k = env().STABILITY_API_KEY;
  if (!k) throw new AIError("NOT_CONFIGURED", "Define STABILITY_API_KEY en el servidor.", false, ID);
  return k;
}

async function post(path: string, form: FormData): Promise<Media> {
  const res = await providerFetch(ID, `${env().STABILITY_BASE_URL.replace(/\/$/, "")}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}`, Accept: "image/*" },
    body: form,
    timeoutMs: 240_000,
  });
  const data = Buffer.from(await res.arrayBuffer());
  const finish = res.headers.get("finish-reason");
  if (finish === "CONTENT_FILTERED") throw new AIError("CONTENT_POLICY", "Resultado filtrado por seguridad", false, ID);
  return { data, mime: res.headers.get("content-type")?.split(";")[0] ?? "image/png" };
}

async function pngBlob(buf: Buffer, maxPixels?: number) {
  let img = sharp(buf);
  if (maxPixels) {
    const m = await img.metadata();
    const px = (m.width ?? 0) * (m.height ?? 0);
    if (px > maxPixels) {
      const scale = Math.sqrt(maxPixels / px);
      img = img.resize(Math.floor(m.width! * scale), Math.floor(m.height! * scale));
    }
  }
  return toBlob(await img.png().toBuffer(), "image/png");
}

const editOperations: EditOperation[] = ["inpaint", "removeBackground", "upscale", "restyle", "searchReplace", "variation"];

export const stabilityProvider: ProviderDefinition = {
  id: ID,
  name: "Stability AI",
  description: "Stable Image: generación, inpainting, quitar fondo, escalado y transformación de estilo.",
  envKeys: ["STABILITY_API_KEY"],
  docsUrl: "https://platform.stability.ai/account/keys",
  isConfigured: () => !!env().STABILITY_API_KEY,
  model: (cap) => (cap === "imageGenerate" ? "stable-image-core" : "stable-image-edit"),

  image: {
    async generate(req: ImageGenRequest) {
      const results: Media[] = [];
      for (let i = 0; i < req.count; i++) {
        const form = new FormData();
        form.append("prompt", req.prompt);
        if (req.negativePrompt) form.append("negative_prompt", req.negativePrompt);
        form.append("aspect_ratio", req.aspectRatio === "4:3" ? "5:4" : req.aspectRatio === "3:4" ? "4:5" : req.aspectRatio);
        form.append("output_format", "png");
        if (req.seed !== undefined) form.append("seed", String(req.seed + i));
        results.push(await post("/v2beta/stable-image/generate/core", form));
      }
      return results;
    },
  },

  imageEdit: {
    editOperations,
    async edit(req: ImageEditRequest) {
      const form = new FormData();
      form.append("output_format", "png");
      switch (req.operation) {
        case "removeBackground":
          form.append("image", await pngBlob(req.image.data, 4_194_304), "image.png");
          return post("/v2beta/stable-image/edit/remove-background", form);
        case "upscale":
          form.append("image", await pngBlob(req.image.data, 1_048_576), "image.png");
          return post("/v2beta/stable-image/upscale/fast", form);
        case "inpaint":
          if (!req.mask) throw new AIError("INVALID_REQUEST", "Falta la máscara", false, ID);
          {
            const m = await sharp(req.image.data).metadata();
            const mask = await sharp(req.mask).resize(m.width, m.height, { fit: "fill" }).greyscale().png().toBuffer();
            form.append("image", await pngBlob(req.image.data), "image.png");
            form.append("mask", toBlob(mask, "image/png"), "mask.png");
          }
          form.append("prompt", req.prompt ?? "");
          return post("/v2beta/stable-image/edit/inpaint", form);
        case "searchReplace":
          form.append("image", await pngBlob(req.image.data), "image.png");
          form.append("prompt", req.prompt ?? "");
          form.append("search_prompt", req.searchPrompt ?? "");
          return post("/v2beta/stable-image/edit/search-and-replace", form);
        case "restyle":
        case "variation":
          form.append("image", await pngBlob(req.image.data), "image.png");
          form.append("mode", "image-to-image");
          form.append("model", "sd3.5-large");
          form.append("prompt", req.prompt || "high quality variation of the same image");
          form.append("strength", String(req.strength ?? (req.operation === "variation" ? 0.45 : 0.7)));
          return post("/v2beta/stable-image/generate/sd3", form);
        default:
          throw new AIError("UNSUPPORTED", `Operación no soportada: ${req.operation}`, false, ID);
      }
    },
  },
};
