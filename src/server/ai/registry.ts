import { AppError } from "../http";
import { getSettings } from "../settings";
import type { EditOperation } from "@/lib/constants";
import type { Capability, ProviderDefinition } from "./types";
import { openaiProvider } from "./providers/openai";
import { stabilityProvider } from "./providers/stability";
import { replicateProvider } from "./providers/replicate";
import { lumaProvider } from "./providers/luma";
import { anthropicProvider } from "./providers/anthropic";
import { localProvider } from "./providers/local";
import { cloudflareProvider } from "./providers/cloudflare";
import { storyboardProvider } from "./providers/storyboard";

/**
 * Registro central de proveedores. Para añadir uno nuevo basta con crear
 * un ProviderDefinition e incluirlo aquí; el resto de la app no cambia.
 */
export const PROVIDERS: ProviderDefinition[] = [openaiProvider, stabilityProvider, replicateProvider, lumaProvider, anthropicProvider, cloudflareProvider, storyboardProvider, localProvider];

export const CAPABILITY_LABELS: Record<Capability, string> = {
  imageGenerate: "Generación de imágenes",
  imageEdit: "Edición de imágenes",
  video: "Generación de video",
  text: "Texto y visión (prompts, análisis)",
};

const PREFERRED_ORDER: Record<Capability, string[]> = {
  imageGenerate: ["openai", "stability", "replicate", "cloudflare"],
  imageEdit: ["stability", "openai", "cloudflare"],
  video: ["replicate", "luma", "storyboard"],
  text: ["anthropic", "openai", "cloudflare"],
};
const rank = (order: string[], id: string) => (order.includes(id) ? order.indexOf(id) : 99);

export function supports(p: ProviderDefinition, cap: Capability): boolean {
  if (cap === "imageGenerate") return !!p.image;
  if (cap === "imageEdit") return !!p.imageEdit;
  if (cap === "video") return !!p.video;
  return !!p.text;
}

export function getProvider(id: string): ProviderDefinition | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export interface ProviderStatus {
  id: string;
  name: string;
  description: string;
  configured: boolean;
  enabled: boolean;
  available: boolean;
  capabilities: Capability[];
  editOperations: EditOperation[];
  envKeys: string[];
  docsUrl: string;
  models: Partial<Record<Capability, string>>;
}

export async function listProviders(): Promise<ProviderStatus[]> {
  const s = await getSettings();
  return PROVIDERS.map((p) => {
    const capabilities = (["imageGenerate", "imageEdit", "video", "text"] as Capability[]).filter((c) => supports(p, c));
    const configured = p.isConfigured();
    const enabled = !s.disabledProviders.includes(p.id);
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      configured,
      enabled,
      available: configured && enabled,
      capabilities,
      editOperations: p.imageEdit?.editOperations ?? [],
      envKeys: p.envKeys,
      docsUrl: p.docsUrl,
      models: Object.fromEntries(capabilities.map((c) => [c, p.model?.(c)])),
    };
  });
}

/**
 * Elige el proveedor para una capacidad: el solicitado, el predeterminado
 * del administrador o el primero disponible. Lanza un error explicativo si
 * no hay ninguno configurado.
 */
export async function resolveProvider(cap: Capability, requested?: string | null, op?: EditOperation): Promise<ProviderDefinition> {
  const s = await getSettings();
  const usable = (p: ProviderDefinition) =>
    supports(p, cap) && p.isConfigured() && !s.disabledProviders.includes(p.id) && (!op || p.imageEdit?.editOperations.includes(op));

  if (requested) {
    const p = getProvider(requested);
    if (!p || !supports(p, cap)) throw new AppError(400, "INVALID_PROVIDER", "Proveedor no válido para esta función");
    if (s.disabledProviders.includes(p.id)) throw new AppError(503, "PROVIDER_DISABLED", `${p.name} está desactivado por el administrador`);
    if (!p.isConfigured()) {
      throw new AppError(503, "PROVIDER_NOT_CONFIGURED", `${p.name} no está configurado. Falta: ${p.envKeys.join(", ")}`, { envKeys: p.envKeys });
    }
    if (op && !p.imageEdit?.editOperations.includes(op)) throw new AppError(400, "UNSUPPORTED_OPERATION", `${p.name} no soporta esta operación`);
    return p;
  }
  const def = s.defaultProviders[cap];
  const preferred = def ? getProvider(def) : undefined;
  if (preferred && usable(preferred)) return preferred;
  // Orden de preferencia por capacidad; el procesamiento local va al final.
  const order = PREFERRED_ORDER[cap];
  const ranked = PROVIDERS.filter((p) => p.id !== "local").sort((a, b) => rank(order, a.id) - rank(order, b.id));
  const found = ranked.find(usable) ?? (usable(localProvider) ? localProvider : undefined);
  if (found) return found;

  const needed = PROVIDERS.filter((p) => supports(p, cap) && (!op || p.imageEdit?.editOperations.includes(op))).flatMap((p) => p.envKeys);
  throw new AppError(
    503,
    "PROVIDER_NOT_CONFIGURED",
    `No hay ningún proveedor de ${CAPABILITY_LABELS[cap].toLowerCase()} configurado. Configura alguna de estas claves: ${needed.join(", ")}`,
    { envKeys: needed },
  );
}
