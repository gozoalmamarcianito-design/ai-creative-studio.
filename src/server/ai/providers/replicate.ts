import { env } from "../../env";
import { AIError } from "../errors";
import { downloadMedia, providerFetch, sleep } from "../http";
import type { ImageGenRequest, Media, ProviderDefinition, VideoRequest } from "../types";

const ID = "replicate";

interface Prediction {
  id: string;
  status: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  output?: unknown;
  error?: string | null;
}

function token() {
  const t = env().REPLICATE_API_TOKEN;
  if (!t) throw new AIError("NOT_CONFIGURED", "Define REPLICATE_API_TOKEN en el servidor.", false, ID);
  return t;
}
const base = () => env().REPLICATE_BASE_URL.replace(/\/$/, "");

/** Crea una predicción y espera el resultado (sondeo con espera creciente). */
export async function runPrediction(model: string, input: Record<string, unknown>, timeoutMs: number, onProgress?: (m: string) => void): Promise<unknown> {
  const headers = { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", Prefer: "wait=30" };
  const [name, version] = model.split(":");
  const url = version ? `${base()}/predictions` : `${base()}/models/${name}/predictions`;
  const body = version ? { version, input } : { input };
  const res = await providerFetch(ID, url, { method: "POST", headers, body: JSON.stringify(body), timeoutMs: 60_000 });
  let pred = (await res.json()) as Prediction;
  const deadline = Date.now() + timeoutMs;
  let delay = 2000;
  while (pred.status === "starting" || pred.status === "processing") {
    if (Date.now() > deadline) throw new AIError("TIMEOUT", "La predicción tardó demasiado", false, ID);
    onProgress?.(pred.status === "starting" ? "Iniciando modelo…" : "Generando…");
    await sleep(delay);
    delay = Math.min(delay * 1.5, 10_000);
    const r = await providerFetch(ID, `${base()}/predictions/${pred.id}`, { headers: { Authorization: `Bearer ${token()}` }, timeoutMs: 30_000 });
    pred = (await r.json()) as Prediction;
  }
  if (pred.status !== "succeeded") {
    const msg = pred.error ?? "La predicción falló";
    throw new AIError(/nsfw|safety|sensitive/i.test(msg) ? "CONTENT_POLICY" : "PROVIDER_ERROR", msg, false, ID);
  }
  return pred.output;
}

function outputUrls(output: unknown): string[] {
  if (typeof output === "string") return [output];
  if (Array.isArray(output)) return output.filter((o): o is string => typeof o === "string");
  if (output && typeof output === "object" && "url" in output) return [String((output as { url: string }).url)];
  return [];
}

export const replicateProvider: ProviderDefinition = {
  id: ID,
  name: "Replicate",
  description: "Modelos abiertos: FLUX para imágenes y modelos de video (texto→video, imagen→video).",
  envKeys: ["REPLICATE_API_TOKEN"],
  docsUrl: "https://replicate.com/account/api-tokens",
  isConfigured: () => !!env().REPLICATE_API_TOKEN,
  model: (cap) => (cap === "video" ? env().REPLICATE_VIDEO_MODEL : env().REPLICATE_IMAGE_MODEL),

  image: {
    async generate(req: ImageGenRequest) {
      const output = await runPrediction(
        env().REPLICATE_IMAGE_MODEL,
        {
          prompt: req.prompt,
          aspect_ratio: req.aspectRatio,
          num_outputs: Math.min(req.count, 4),
          output_format: "png",
          ...(req.seed !== undefined ? { seed: req.seed } : {}),
        },
        180_000,
      );
      const urls = outputUrls(output);
      if (!urls.length) throw new AIError("PROVIDER_ERROR", "Sin imágenes en la salida", true, ID);
      const results: Media[] = [];
      for (const u of urls) results.push(await downloadMedia(ID, u));
      return results;
    },
  },

  video: {
    async generateVideo(req: VideoRequest, onProgress) {
      const input: Record<string, unknown> = { prompt: req.prompt, prompt_optimizer: true };
      if (req.image) input.first_frame_image = `data:${req.image.mime};base64,${req.image.data.toString("base64")}`;
      const output = await runPrediction(env().REPLICATE_VIDEO_MODEL, input, 15 * 60_000, onProgress);
      const url = outputUrls(output)[0];
      if (!url) throw new AIError("PROVIDER_ERROR", "Sin video en la salida", false, ID);
      return downloadMedia(ID, url);
    },
  },
};
