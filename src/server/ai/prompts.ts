import { z } from "zod";
import { AIError } from "./errors";
import type { FlyerCopy } from "./types";

export const ENHANCE_SYSTEM = (target: "image" | "video", style?: string) =>
  `Eres un experto en dirección de arte y en escribir prompts para modelos de ${target === "image" ? "generación de imágenes" : "generación de video"}.
Reescribe el prompt del usuario para obtener un resultado de alta calidad: concreta el sujeto, la composición, la iluminación, la paleta de color, el ambiente${target === "video" ? ", el movimiento de cámara y la acción" : ", el encuadre y el nivel de detalle"}.
${style ? `Respeta este estilo artístico: ${style}.` : ""}
Conserva la intención original y el idioma del usuario. No añadas texto que deba aparecer escrito en la imagen salvo que el usuario lo pida.
Responde SOLO con el prompt mejorado, sin comillas, sin explicaciones, en un único párrafo de máximo 120 palabras.`;

export const DESCRIBE_SYSTEM =
  "Eres un analista visual. Describe imágenes con precisión en español: sujeto, composición, colores, estilo, iluminación y texto visible. Si el usuario pregunta algo concreto, respóndelo directamente. Sé conciso (máximo 150 palabras).";

export const FLYER_SYSTEM = `Eres un redactor publicitario experto en flyers. A partir de la descripción del usuario, crea textos breves y persuasivos en el idioma del usuario.
Devuelve EXCLUSIVAMENTE un objeto JSON con estas claves:
{"title": "titular de máximo 6 palabras", "subtitle": "subtítulo de máximo 12 palabras", "body": "detalles clave (fecha, lugar, oferta) en máximo 30 palabras", "cta": "llamada a la acción de máximo 4 palabras", "imagePrompt": "prompt en inglés para generar una imagen de fondo SIN texto, acorde al flyer"}`;

const flyerSchema = z.object({
  title: z.string().max(120),
  subtitle: z.string().max(200),
  body: z.string().max(400),
  cta: z.string().max(80),
  imagePrompt: z.string().max(1000),
});

export function parseFlyerCopy(text: string): FlyerCopy {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new AIError("PROVIDER_ERROR", "La IA no devolvió JSON válido", true);
  try {
    return flyerSchema.parse(JSON.parse(match[0]));
  } catch {
    throw new AIError("PROVIDER_ERROR", "La IA devolvió un formato inesperado", true);
  }
}

/** Limpia la respuesta de mejora de prompt (quita comillas y prefijos). */
export function cleanPrompt(text: string): string {
  return text
    .replace(/^(prompt( mejorado)?|improved prompt)\s*:\s*/i, "")
    .replace(/^["'«“]+|["'»”]+$/g, "")
    .trim()
    .slice(0, 4000);
}
