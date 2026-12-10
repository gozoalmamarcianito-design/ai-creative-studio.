/** Tipos de datos que el cliente recibe de la API. */
export interface AssetDTO {
  id: string;
  kind: "IMAGE" | "VIDEO";
  source: "UPLOAD" | "GENERATED" | "EDITED" | "FLYER" | "VIDEO";
  title: string | null;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  prompt: string | null;
  provider: string | null;
  model: string | null;
  favorite: boolean;
  projectId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  url: string;
  thumbUrl: string;
}

export interface JobDTO {
  id: string;
  type: "IMAGE_GENERATE" | "IMAGE_EDIT" | "VIDEO_GENERATE" | "VIDEO_SLIDESHOW";
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELED";
  provider: string;
  model: string | null;
  input: Record<string, unknown>;
  error: string | null;
  errorCode: string | null;
  attempts: number;
  progress: string | null;
  assetIds: string[];
  createdAt: string;
  startedAt?: string | null;
  finishedAt: string | null;
  /** Trabajos por delante en la cola (sólo cuando está en cola). */
  queueAhead?: number | null;
}

export type Capability = "imageGenerate" | "imageEdit" | "video" | "text";

export interface ProviderDTO {
  id: string;
  name: string;
  description: string;
  configured: boolean;
  enabled: boolean;
  available: boolean;
  capabilities: Capability[];
  editOperations: string[];
  envKeys: string[];
  docsUrl: string;
  models: Partial<Record<Capability, string>>;
}

export interface StyleDTO {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  promptSuffix: string;
  negativePrompt: string | null;
  accentColor: string;
  isActive: boolean;
  sortOrder: number;
}

export interface ProjectDTO {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  assetCount?: number;
  flyerCount?: number;
  previews?: string[];
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "EDITOR" | "USER";
}
