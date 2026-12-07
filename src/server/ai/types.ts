import type { AspectRatio, EditOperation } from "@/lib/constants";

export type Capability = "imageGenerate" | "imageEdit" | "video" | "text";

export interface Media {
  data: Buffer;
  mime: string;
}

export interface ImageGenRequest {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: AspectRatio;
  count: number;
  quality?: "low" | "medium" | "high";
  seed?: number;
}

export interface ImageEditRequest {
  operation: EditOperation;
  image: Media;
  /** PNG en escala de grises: blanco = zona a modificar. */
  mask?: Buffer;
  prompt?: string;
  searchPrompt?: string;
  strength?: number;
}

export interface VideoRequest {
  prompt: string;
  image?: Media & { signedUrl?: string };
  aspectRatio: AspectRatio;
  durationSec: number;
}

export interface FlyerCopy {
  title: string;
  subtitle: string;
  body: string;
  cta: string;
  imagePrompt: string;
}

export interface ImageProvider {
  generate(req: ImageGenRequest): Promise<Media[]>;
}
export interface ImageEditProvider {
  editOperations: EditOperation[];
  edit(req: ImageEditRequest): Promise<Media>;
}
export interface VideoProvider {
  generateVideo(req: VideoRequest, onProgress?: (msg: string) => void): Promise<Media>;
}
export interface TextProvider {
  enhancePrompt(prompt: string, opts: { target: "image" | "video"; style?: string }): Promise<string>;
  describeImage(image: Media, question?: string): Promise<string>;
  flyerCopy(brief: string, tone: string): Promise<FlyerCopy>;
}

export interface ProviderDefinition {
  id: string;
  name: string;
  description: string;
  /** Variables de entorno necesarias para activarlo. */
  envKeys: string[];
  docsUrl: string;
  isConfigured(): boolean;
  model?(cap: Capability): string | undefined;
  image?: ImageProvider;
  imageEdit?: ImageEditProvider;
  video?: VideoProvider;
  text?: TextProvider;
}
