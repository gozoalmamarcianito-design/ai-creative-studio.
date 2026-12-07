/** Constantes compartidas entre cliente y servidor. */

export const ASPECT_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

export const ASPECT_LABELS: Record<AspectRatio, string> = {
  "1:1": "Cuadrado 1:1",
  "16:9": "Horizontal 16:9",
  "9:16": "Vertical 9:16",
  "4:3": "Clásico 4:3",
  "3:4": "Retrato 3:4",
  "3:2": "Foto 3:2",
  "2:3": "Póster 2:3",
};

export const EDIT_OPERATIONS = ["inpaint", "removeBackground", "upscale", "restyle", "searchReplace", "variation"] as const;
export type EditOperation = (typeof EDIT_OPERATIONS)[number];

export const EDIT_LABELS: Record<EditOperation, { label: string; description: string; needsPrompt: boolean; needsMask: boolean }> = {
  inpaint: { label: "Rellenar zona con IA", description: "Pinta una zona y describe qué debe aparecer allí.", needsPrompt: true, needsMask: true },
  removeBackground: { label: "Quitar fondo", description: "Elimina el fondo y deja un PNG transparente.", needsPrompt: false, needsMask: false },
  upscale: { label: "Mejorar resolución", description: "Aumenta la resolución de la imagen.", needsPrompt: false, needsMask: false },
  restyle: { label: "Transformar estilo", description: "Reinterpreta toda la imagen según tu descripción.", needsPrompt: true, needsMask: false },
  searchReplace: { label: "Buscar y reemplazar", description: "Indica un objeto a buscar y con qué reemplazarlo.", needsPrompt: true, needsMask: false },
  variation: { label: "Variación", description: "Crea una variante de la imagen manteniendo la composición.", needsPrompt: false, needsMask: false },
};

export const JOB_TYPE_LABELS: Record<string, string> = {
  IMAGE_GENERATE: "Generación de imagen",
  IMAGE_EDIT: "Edición de imagen",
  VIDEO_GENERATE: "Video con IA",
  VIDEO_SLIDESHOW: "Video presentación",
};

export const JOB_STATUS_LABELS: Record<string, string> = {
  QUEUED: "En cola",
  RUNNING: "Procesando",
  SUCCEEDED: "Completado",
  FAILED: "Error",
  CANCELED: "Cancelado",
};

export const VIDEO_RESOLUTIONS: Record<"16:9" | "9:16" | "1:1", { w: number; h: number }> = {
  "16:9": { w: 1280, h: 720 },
  "9:16": { w: 720, h: 1280 },
  "1:1": { w: 1080, h: 1080 },
};

export const TRANSITIONS = ["fade", "slideleft", "slideright", "circleopen", "dissolve", "wipeleft", "smoothup", "none"] as const;
export type Transition = (typeof TRANSITIONS)[number];
