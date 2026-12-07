import { env } from "../../env";
import { AIError } from "../errors";
import { downloadMedia, providerFetch, sleep } from "../http";
import type { ProviderDefinition, VideoRequest } from "../types";

const ID = "luma";

interface Generation {
  id: string;
  state: "queued" | "dreaming" | "completed" | "failed";
  failure_reason?: string | null;
  assets?: { video?: string };
}

function key() {
  const k = env().LUMA_API_KEY;
  if (!k) throw new AIError("NOT_CONFIGURED", "Define LUMA_API_KEY en el servidor.", false, ID);
  return k;
}
const base = () => env().LUMA_BASE_URL.replace(/\/$/, "");

export const lumaProvider: ProviderDefinition = {
  id: ID,
  name: "Luma Dream Machine",
  description: "Videos cinematográficos de texto→video e imagen→video (modelo Ray).",
  envKeys: ["LUMA_API_KEY"],
  docsUrl: "https://lumalabs.ai/dream-machine/api/keys",
  isConfigured: () => !!env().LUMA_API_KEY,
  model: () => env().LUMA_VIDEO_MODEL,

  video: {
    async generateVideo(req: VideoRequest, onProgress) {
      const body: Record<string, unknown> = {
        prompt: req.prompt,
        model: env().LUMA_VIDEO_MODEL,
        aspect_ratio: ["16:9", "9:16", "1:1", "4:3", "3:4"].includes(req.aspectRatio) ? req.aspectRatio : "16:9",
        duration: req.durationSec > 6 ? "9s" : "5s",
      };
      if (req.image) {
        // Luma necesita una URL pública: se usa una URL firmada temporal de esta app.
        if (!req.image.signedUrl || /localhost|127\.0\.0\.1/.test(req.image.signedUrl)) {
          throw new AIError("UNSUPPORTED", "Luma requiere que la app sea accesible públicamente (APP_URL) para imagen→video.", false, ID);
        }
        body.keyframes = { frame0: { type: "image", url: req.image.signedUrl } };
      }
      const headers = { Authorization: `Bearer ${key()}`, "Content-Type": "application/json", Accept: "application/json" };
      const res = await providerFetch(ID, `${base()}/generations`, { method: "POST", headers, body: JSON.stringify(body), timeoutMs: 60_000 });
      let gen = (await res.json()) as Generation;
      const deadline = Date.now() + 15 * 60_000;
      while (gen.state !== "completed") {
        if (gen.state === "failed") {
          const reason = gen.failure_reason ?? "La generación falló";
          throw new AIError(/moderat|policy|safety/i.test(reason) ? "CONTENT_POLICY" : "PROVIDER_ERROR", reason, false, ID);
        }
        if (Date.now() > deadline) throw new AIError("TIMEOUT", "La generación tardó demasiado", false, ID);
        onProgress?.(gen.state === "queued" ? "En cola en Luma…" : "Generando video…");
        await sleep(5000);
        const r = await providerFetch(ID, `${base()}/generations/${gen.id}`, { headers, timeoutMs: 30_000 });
        gen = (await r.json()) as Generation;
      }
      if (!gen.assets?.video) throw new AIError("PROVIDER_ERROR", "Sin video en la respuesta", false, ID);
      return downloadMedia(ID, gen.assets.video);
    },
  },
};
