import { z } from "zod";
import { ASPECT_RATIOS, EDIT_OPERATIONS, TRANSITIONS } from "@/lib/constants";

export const imageGenerateInput = z.object({
  prompt: z.string().trim().min(3, "Describe la imagen (mínimo 3 caracteres)").max(4000),
  negativePrompt: z.string().trim().max(1000).optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).default("1:1"),
  count: z.number().int().min(1).max(20).default(1),
  quality: z.enum(["low", "medium", "high"]).default("medium"),
  styleId: z.string().max(50).nullish(),
  seed: z.number().int().min(0).max(4294967295).optional(),
  originalPrompt: z.string().max(4000).optional(),
  referenceAssetIds: z.array(z.string().max(50)).max(20, "Máximo 20 imágenes de referencia").optional(),
});

export const imageEditInput = z.object({
  assetId: z.string().min(1).max(50),
  operation: z.enum(EDIT_OPERATIONS),
  prompt: z.string().trim().max(2000).optional(),
  searchPrompt: z.string().trim().max(500).optional(),
  strength: z.number().min(0.05).max(1).optional(),
  maskKey: z.string().max(300).optional(),
});

export const videoGenerateInput = z.object({
  prompt: z.string().trim().min(3).max(2000),
  assetId: z.string().max(50).nullish(),
  aspectRatio: z.enum(ASPECT_RATIOS).default("16:9"),
  durationSec: z.number().int().min(3).max(30).default(5),
  referenceAssetIds: z.array(z.string().max(50)).max(20, "Máximo 20 imágenes de referencia").optional(),
});

export const slideshowInput = z.object({
  assetIds: z.array(z.string().max(50)).min(1, "Selecciona al menos una imagen").max(60, "Máximo 60 imágenes por video"),
  secondsPerImage: z.number().min(1).max(15).default(3),
  transition: z.enum(TRANSITIONS).default("fade"),
  transitionSec: z.number().min(0.2).max(2).default(0.8),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
  kenBurns: z.boolean().default(true),
  title: z.string().trim().max(80).optional(),
  fps: z.number().int().min(15).max(60).default(30),
});

export type ImageGenerateInput = z.infer<typeof imageGenerateInput>;
export type ImageEditInput = z.infer<typeof imageEditInput>;
export type VideoGenerateInput = z.infer<typeof videoGenerateInput>;
export type SlideshowInput = z.infer<typeof slideshowInput>;
