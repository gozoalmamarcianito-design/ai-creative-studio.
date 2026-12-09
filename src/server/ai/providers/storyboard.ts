import { AIError } from "../errors";
import type { Media, ProviderDefinition, VideoRequest } from "../types";
import { renderSlideshow } from "../../files/slideshow";
import { openaiProvider } from "./openai";
import { stabilityProvider } from "./stability";
import { replicateProvider } from "./replicate";
import { cloudflareProvider } from "./cloudflare";

const ID = "storyboard";
const IMAGE_SOURCES = [cloudflareProvider, openaiProvider, stabilityProvider, replicateProvider];

/** Planos de cámara que dan variedad a las escenas manteniendo el mismo tema. */
export const SHOTS = [
  "wide establishing shot",
  "medium shot",
  "close-up detail shot",
  "dramatic low angle shot",
  "cinematic side view",
  "aerial view from above",
  "over-the-shoulder perspective",
  "golden hour wide shot",
];

const TRANSITION_SEC = 0.8;

/** Cuántas escenas usar según la duración pedida (≈2,5 s por escena, de 2 a 8). */
export function sceneCount(durationSec: number): number {
  return Math.max(2, Math.min(SHOTS.length, Math.round(durationSec / 2.5)));
}

/** Segundos por escena para que el total (con transiciones solapadas) dé la duración pedida. */
export function secondsPerScene(durationSec: number, n: number): number {
  if (n <= 1) return durationSec;
  return (durationSec + (n - 1) * TRANSITION_SEC) / n;
}

export function scenePrompts(prompt: string, n: number): string[] {
  return SHOTS.slice(0, n).map((shot) => `${prompt}, ${shot}, cinematic film still, consistent characters and style, highly detailed`);
}

function videoAspect(a: VideoRequest["aspectRatio"]): "16:9" | "9:16" | "1:1" {
  if (a === "16:9" || a === "9:16" || a === "1:1") return a;
  return a === "4:3" || a === "3:2" ? "16:9" : "9:16";
}

/**
 * Video por escenas: genera varias imágenes con el proveedor de imágenes disponible
 * (p. ej. Cloudflare, gratis) y las anima en la propia PC con ffmpeg (zoom, movimiento
 * y transiciones). No es video generado fotograma a fotograma por IA.
 */
export const storyboardProvider: ProviderDefinition = {
  id: ID,
  name: "Video por escenas (gratis)",
  description:
    "Crea varias escenas con tu proveedor de imágenes (p. ej. Cloudflare gratis) y las anima en tu PC con zoom, movimiento y transiciones. Necesita un proveedor de imágenes configurado.",
  envKeys: [],
  docsUrl: "",
  isConfigured: () => IMAGE_SOURCES.some((p) => p.isConfigured()),
  model: () => "escenas + ffmpeg",

  video: {
    async generateVideo(req: VideoRequest, onProgress) {
      const aspectRatio = videoAspect(req.aspectRatio);
      const scenes: Buffer[] = [];

      if (req.image) {
        // Imagen→video: se anima la imagen elegida durante todo el video.
        scenes.push(req.image.data);
      } else {
        // Import diferido para evitar un ciclo de módulos con el registro.
        const { resolveProvider } = await import("../registry");
        const imgProvider = await resolveProvider("imageGenerate");
        if (imgProvider.id === ID || !imgProvider.image) throw new AIError("NOT_CONFIGURED", "No hay proveedor de imágenes configurado.", false, ID);

        let base = req.prompt;
        try {
          const textProvider = await resolveProvider("text");
          if (textProvider.text) base = (await textProvider.text.enhancePrompt(req.prompt, { target: "image" })) || req.prompt;
        } catch {
          // Sin proveedor de texto (o falla): se usa el prompt original.
        }

        const prompts = scenePrompts(base, sceneCount(req.durationSec));
        let lastError: unknown;
        for (const [i, p] of prompts.entries()) {
          onProgress?.(`Creando escena ${i + 1} de ${prompts.length} con ${imgProvider.name}…`);
          try {
            const [img]: Media[] = await imgProvider.image.generate({ prompt: p, aspectRatio, count: 1, quality: "medium" });
            if (img) scenes.push(img.data);
          } catch (e) {
            lastError = e;
            // Un error de configuración o de contenido no se arregla con la siguiente escena.
            if (e instanceof AIError && !e.retryable && e.code !== "PROVIDER_ERROR") throw e;
          }
        }
        if (scenes.length < 2) {
          if (lastError) throw lastError;
          throw new AIError("PROVIDER_ERROR", "No se pudieron crear las escenas del video.", true, ID);
        }
      }

      const data = await renderSlideshow(
        scenes,
        {
          aspectRatio,
          secondsPerImage: secondsPerScene(req.durationSec, scenes.length),
          transition: "fade",
          transitionSec: TRANSITION_SEC,
          kenBurns: true,
          fps: 30,
        },
        onProgress,
      );
      return { data, mime: "video/mp4" };
    },
  },
};
