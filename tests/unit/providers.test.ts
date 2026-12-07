/**
 * Verifica los adaptadores reales de cada proveedor (formato de petición,
 * autenticación, manejo de respuestas y errores) contra el servidor simulado.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import { openaiProvider } from "@/server/ai/providers/openai";
import { stabilityProvider } from "@/server/ai/providers/stability";
import { replicateProvider } from "@/server/ai/providers/replicate";
import { anthropicProvider } from "@/server/ai/providers/anthropic";
import { localProvider } from "@/server/ai/providers/local";
import { AIError } from "@/server/ai/errors";

let mock: typeof import("../mock-ai-server");
beforeAll(async () => {
  mock = await import("../mock-ai-server");
  await mock.ready;
});
afterAll(() => mock.closeMock());

const img = async () => ({ data: await sharp({ create: { width: 256, height: 256, channels: 3, background: "#123456" } }).png().toBuffer(), mime: "image/png" });

describe("adaptadores de proveedores", () => {
  it("OpenAI genera imágenes y envía la clave sólo en la cabecera", async () => {
    const out = await openaiProvider.image!.generate({ prompt: "un faro", aspectRatio: "1:1", count: 2 });
    expect(out).toHaveLength(2);
    expect(out[0].mime).toBe("image/png");
    const call = mock.calls.findLast((c) => c.url.includes("/images/generations"));
    expect(call?.auth).toBe("present");
  });
  it("OpenAI traduce el rechazo por políticas a CONTENT_POLICY", async () => {
    await expect(openaiProvider.image!.generate({ prompt: "FORBIDDEN", aspectRatio: "1:1", count: 1 })).rejects.toMatchObject({ code: "CONTENT_POLICY" });
  });
  it("Stability genera y quita fondos", async () => {
    const gen = await stabilityProvider.image!.generate({ prompt: "montaña", aspectRatio: "16:9", count: 1 });
    expect(gen[0].data.length).toBeGreaterThan(100);
    const edited = await stabilityProvider.imageEdit!.edit({ operation: "removeBackground", image: await img() });
    expect(edited.mime).toMatch(/^image\//);
  });
  it("Replicate espera la predicción y descarga el resultado", async () => {
    const out = await replicateProvider.image!.generate({ prompt: "gato", aspectRatio: "1:1", count: 1 });
    expect(out[0].data.length).toBeGreaterThan(100);
  });
  it("Anthropic mejora prompts con el SDK oficial", async () => {
    const p = await anthropicProvider.text!.enhancePrompt("un gato", { target: "image" });
    expect(typeof p).toBe("string");
    expect(p.length).toBeGreaterThan(0);
  });
  it("el procesamiento local escala 2×", async () => {
    const out = await localProvider.imageEdit!.edit({ operation: "upscale", image: await img() });
    const meta = await sharp(out.data).metadata();
    expect(meta.width).toBe(512);
  });
  it("las operaciones no soportadas devuelven un error claro", async () => {
    await expect(localProvider.imageEdit!.edit({ operation: "removeBackground", image: await img() })).rejects.toBeInstanceOf(AIError);
  });
});
