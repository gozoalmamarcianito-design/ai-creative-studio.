import sharp from "sharp";
import { AIError } from "../errors";
import type { ProviderDefinition } from "../types";

/**
 * Procesamiento local sin IA externa (siempre disponible).
 * Sólo ofrece operaciones deterministas reales; no "simula" IA.
 */
export const localProvider: ProviderDefinition = {
  id: "local",
  name: "Procesamiento local",
  description: "Operaciones clásicas en el servidor (sin IA externa): escalado Lanczos 2×. Siempre disponible.",
  envKeys: [],
  docsUrl: "",
  isConfigured: () => true,
  model: () => "sharp-lanczos3",
  imageEdit: {
    editOperations: ["upscale"],
    async edit(req) {
      if (req.operation !== "upscale") throw new AIError("UNSUPPORTED", "El procesamiento local sólo permite escalar.", false, "local");
      const meta = await sharp(req.image.data).metadata();
      const w = meta.width ?? 0;
      const h = meta.height ?? 0;
      if (w * h * 4 > 40_000_000) throw new AIError("INVALID_REQUEST", "La imagen ya es demasiado grande para escalarla.", false, "local");
      const data = await sharp(req.image.data)
        .resize(w * 2, h * 2, { kernel: "lanczos3" })
        .sharpen({ sigma: 0.8 })
        .png()
        .toBuffer();
      return { data, mime: "image/png" };
    },
  },
};
