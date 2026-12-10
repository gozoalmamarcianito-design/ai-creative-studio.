import type { Prisma } from "@prisma/client";
import sharp from "sharp";
import { db } from "../db";
import { readAsset } from "../assets";
import { logger } from "../logger";
import { AIError } from "./errors";

/** Máximo de imágenes de referencia por pedido. */
export const MAX_REFERENCES = 20;

export const REFERENCE_QUESTION =
  "Describe this image as visual inspiration for an image generator. In English, in at most 40 words, list: art style, color palette, composition, lighting, mood and main subject. Reply only with the comma-separated list.";

/**
 * Analiza las imágenes de referencia con el proveedor de visión (Cloudflare, OpenAI o
 * Anthropic) y devuelve un resumen para añadir al prompt. Cada descripción se guarda en
 * la imagen, así la misma referencia no se vuelve a analizar.
 */
export async function referenceNotes(userId: string, ids: string[] | undefined | null, progress: (m: string) => void = () => {}): Promise<string> {
  const unique = [...new Set(ids ?? [])].slice(0, MAX_REFERENCES);
  if (!unique.length) return "";
  const assets = await db.asset.findMany({ where: { id: { in: unique }, userId, kind: "IMAGE" } });
  const ordered = unique.map((id) => assets.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a);
  if (!ordered.length) return "";

  const notes: string[] = [];
  let vision: Awaited<ReturnType<typeof getVision>> | null = null;
  let lastError: unknown;
  for (const [i, a] of ordered.entries()) {
    const meta = (a.metadata ?? {}) as Record<string, unknown>;
    if (typeof meta.referenceNotes === "string" && meta.referenceNotes) {
      notes.push(meta.referenceNotes);
      continue;
    }
    progress(`Analizando imagen de referencia ${i + 1} de ${ordered.length}…`);
    vision ??= await getVision();
    try {
      const small = await sharp(await readAsset(a)).resize(512, 512, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      const text = clean(await vision.describeImage({ data: small, mime: "image/jpeg" }, REFERENCE_QUESTION));
      if (!text) continue;
      notes.push(text);
      await db.asset.update({ where: { id: a.id }, data: { metadata: { ...meta, referenceNotes: text } as Prisma.InputJsonValue } });
    } catch (e) {
      lastError = e;
      logger.warn("No se pudo analizar una imagen de referencia", { assetId: a.id, err: e });
      if (e instanceof AIError && (e.code === "NOT_CONFIGURED" || e.code === "AUTH")) throw e;
    }
  }
  if (!notes.length) {
    if (lastError instanceof AIError) throw lastError;
    throw new AIError("PROVIDER_ERROR", "No se pudieron analizar las imágenes de referencia.", true);
  }
  return summarize(notes);
}

async function getVision() {
  const { resolveProvider } = await import("./registry");
  try {
    const p = await resolveProvider("text");
    if (!p.text) throw new Error("sin texto");
    return p.text;
  } catch {
    throw new AIError(
      "NOT_CONFIGURED",
      "Para usar imágenes de referencia hace falta un proveedor de texto y visión (Cloudflare, OpenAI o Anthropic).",
      false,
    );
  }
}

function clean(s: string): string {
  return s.replace(/\s+/g, " ").replace(/^["'\s]+|["'\s]+$/g, "").slice(0, 400);
}

/** Une las descripciones en un texto corto (sin repetir términos) para el prompt. */
export function summarize(notes: string[], maxLen = 1200): string {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const n of notes) {
    for (const raw of n.split(/[,;\n]+/)) {
      const t = raw.trim().replace(/\.$/, "");
      const key = t.toLowerCase();
      if (t.length < 2 || seen.has(key)) continue;
      seen.add(key);
      terms.push(t);
    }
  }
  let out = "";
  for (const t of terms) {
    const next = out ? `${out}, ${t}` : t;
    if (next.length > maxLen) break;
    out = next;
  }
  return out;
}

/** Añade las ideas de las referencias al prompt respetando el largo máximo. */
export function withReferences(prompt: string, notes: string, maxLen: number): string {
  if (!notes) return prompt;
  const extra = `. Inspired by the reference images: ${notes}`;
  return (prompt + extra).slice(0, maxLen);
}
