/**
 * "Video por escenas": genera escenas con Cloudflare (servidor simulado) y las
 * renderiza de verdad con ffmpeg. Sólo Cloudflare queda configurado, como en la
 * instalación gratuita de Windows.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";

// Puerto propio para no chocar con providers.test.ts (los archivos corren en paralelo).
process.env.MOCK_PORT = "4012";
process.env.CLOUDFLARE_BASE_URL = "http://localhost:4012/client/v4";
for (const k of ["OPENAI_API_KEY", "STABILITY_API_KEY", "REPLICATE_API_TOKEN", "ANTHROPIC_API_KEY", "LUMA_API_KEY"]) delete process.env[k];

let mock: typeof import("../mock-ai-server");
beforeAll(async () => {
  mock = await import("../mock-ai-server");
  await mock.ready;
});
afterAll(() => mock.closeMock());

async function probe(buf: Buffer) {
  const f = path.join(await fs.mkdtemp(path.join(os.tmpdir(), "sb-")), "v.mp4");
  await fs.writeFile(f, buf);
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height:format=duration", "-of", "json", f]).toString();
  const j = JSON.parse(out) as { streams: { width: number; height: number }[]; format: { duration: string } };
  return { width: j.streams[0].width, height: j.streams[0].height, duration: Number(j.format.duration) };
}

describe("video por escenas", () => {
  it("cálculo de escenas y duración", async () => {
    const { sceneCount, secondsPerScene, scenePrompts } = await import("@/server/ai/providers/storyboard");
    expect(sceneCount(5)).toBe(2);
    expect(sceneCount(9)).toBe(4);
    expect(sceneCount(30)).toBe(8);
    const n = 4, d = secondsPerScene(9, n);
    expect(n * d - (n - 1) * 0.8).toBeCloseTo(9, 5);
    expect(scenePrompts("un faro", 3)).toHaveLength(3);
    expect(new Set(scenePrompts("un faro", 3)).size).toBe(3);
  });

  it("se activa sólo con Cloudflare y aparece como proveedor de video", async () => {
    const { resolveProvider } = await import("@/server/ai/registry");
    const p = await resolveProvider("video");
    expect(p.id).toBe("storyboard");
  });

  it("texto→video: crea las escenas con Cloudflare y renderiza un MP4 de la duración pedida", async () => {
    const { storyboardProvider } = await import("@/server/ai/providers/storyboard");
    const before = mock.calls.filter((c) => c.url.includes("flux-1-schnell")).length;
    const steps: string[] = [];
    const out = await storyboardProvider.video!.generateVideo({ prompt: "un faro en la costa", aspectRatio: "9:16", durationSec: 9 }, (m) => steps.push(m));
    expect(out.mime).toBe("video/mp4");
    const info = await probe(out.data);
    expect(info).toMatchObject({ width: 720, height: 1280 });
    expect(info.duration).toBeGreaterThan(8.5);
    expect(info.duration).toBeLessThan(9.6);
    expect(mock.calls.filter((c) => c.url.includes("flux-1-schnell")).length - before).toBe(4);
    expect(steps.some((s) => s.includes("Cloudflare"))).toBe(true);
  }, 120_000);

  it("imagen→video: anima la imagen elegida sin llamar a la IA", async () => {
    const { storyboardProvider } = await import("@/server/ai/providers/storyboard");
    const before = mock.calls.length;
    const data = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#884422" } }).png().toBuffer();
    const out = await storyboardProvider.video!.generateVideo({ prompt: "zoom lento", image: { data, mime: "image/png" }, aspectRatio: "16:9", durationSec: 5 });
    const info = await probe(out.data);
    expect(info).toMatchObject({ width: 1280, height: 720 });
    expect(info.duration).toBeGreaterThan(4.5);
    expect(info.duration).toBeLessThan(5.6);
    expect(mock.calls.length).toBe(before);
  }, 120_000);

  it("si Cloudflare rechaza el contenido, devuelve el error en vez de un video vacío", async () => {
    const { storyboardProvider } = await import("@/server/ai/providers/storyboard");
    await expect(storyboardProvider.video!.generateVideo({ prompt: "FORBIDDEN", aspectRatio: "1:1", durationSec: 5 })).rejects.toMatchObject({ code: "CONTENT_POLICY" });
  });
});
