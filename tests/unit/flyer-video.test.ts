import { describe, expect, it } from "vitest";
import { wrapText, fitText, escapeXml, renderFlyerSvg, FLYER_TEMPLATES, FLYER_SIZES, flyerDataSchema } from "@/lib/flyer";
import { buildSlideshowArgs } from "@/server/jobs/handlers/video";
import { backoffMs } from "@/server/jobs/worker";
import { slideshowInput } from "@/server/jobs/schemas";
import { parseFlyerCopy, cleanPrompt } from "@/server/ai/prompts";

describe("texto de flyers", () => {
  it("escapa XML para evitar inyección en el SVG", () => {
    expect(escapeXml(`<script>"&'`)).toBe("&lt;script&gt;&quot;&amp;&apos;");
  });
  it("ajusta líneas al ancho disponible", () => {
    const lines = wrapText("uno dos tres cuatro cinco seis siete ocho", 200, 40);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(l.length * 40 * 0.56).toBeLessThanOrEqual(200 + 40);
  });
  it("reduce el tamaño antes de exceder el máximo de líneas", () => {
    const r = fitText("SUPERCALIFRAGILISTICO ESPIALIDOSO", 400, 120, 2, 30, 0.6);
    expect(r.lines.length).toBeLessThanOrEqual(2);
    expect(r.size).toBeLessThan(120);
  });
  it("todas las plantillas generan SVG válido en todos los tamaños", () => {
    for (const t of FLYER_TEMPLATES) {
      const data = flyerDataSchema.parse({ ...t.defaults, title: "Gran <Apertura>" });
      for (const size of Object.keys(FLYER_SIZES) as (keyof typeof FLYER_SIZES)[]) {
        const { svg, width, height } = renderFlyerSvg(t.id, { ...data, size });
        expect(svg.startsWith("<svg")).toBe(true);
        expect(svg).toContain("&lt;Apertura&gt;");
        expect(svg).not.toContain("<Apertura>");
        expect(width).toBe(FLYER_SIZES[size].w);
        expect(height).toBe(FLYER_SIZES[size].h);
      }
    }
  });
});

describe("procesado de respuestas de IA", () => {
  it("extrae el JSON del texto del flyer aunque venga con texto alrededor", () => {
    const c = parseFlyerCopy('Aquí tienes:\n```json\n{"title":"T","subtitle":"S","body":"B","cta":"C","imagePrompt":"P"}\n```');
    expect(c.title).toBe("T");
    expect(c.imagePrompt).toBe("P");
  });
  it("limpia comillas y prefijos del prompt mejorado", () => {
    expect(cleanPrompt('"Un gato astronauta"')).toBe("Un gato astronauta");
  });
});

describe("cola de trabajos y video", () => {
  it("el reintento usa espera exponencial con tope", () => {
    expect(backoffMs(1)).toBeGreaterThanOrEqual(5000);
    expect(backoffMs(1)).toBeLessThan(6000);
    expect(backoffMs(2)).toBeGreaterThanOrEqual(10000);
    expect(backoffMs(20)).toBeLessThan(121_000);
  });
  it("construye argumentos de ffmpeg sin shell y con transiciones correctas", () => {
    const input = slideshowInput.parse({ assetIds: ["a", "b", "c"], secondsPerImage: 3, transition: "fade", transitionSec: 1 });
    const args = buildSlideshowArgs({ ...input, files: ["/t/0.png", "/t/1.png", "/t/2.png"], out: "/t/out.mp4" });
    const fc = args[args.indexOf("-filter_complex") + 1];
    expect(fc).toContain("xfade=transition=fade:duration=1.00:offset=2.00");
    expect(fc).toContain("offset=4.00");
    expect(args.at(-1)).toBe("/t/out.mp4");
    expect(args.filter((a) => a === "-i")).toHaveLength(3);
  });
  it("sin transición concatena los clips", () => {
    const input = slideshowInput.parse({ assetIds: ["a", "b"], transition: "none", kenBurns: false, aspectRatio: "9:16" });
    const args = buildSlideshowArgs({ ...input, files: ["/a.png", "/b.png"], out: "/o.mp4" });
    const fc = args[args.indexOf("-filter_complex") + 1];
    expect(fc).toContain("concat=n=2");
    expect(fc).toContain("scale=720:1280");
  });
});

describe("ffmpeg con rutas de Windows y caracteres especiales", () => {
  it("escapa rutas tipo C:\\Users\\O'Brien para los filtros", async () => {
    const { ffmpegFilterPath } = await import("@/server/jobs/handlers/video");
    expect(ffmpegFilterPath("C:\\Users\\O'Brien\\title.txt")).toBe(String.raw`C\\:/Users/O\\\'Brien/title.txt`);
  });
  it("renderiza un video con título desde una carpeta con «:» y apóstrofo", async () => {
    const fs = await import("fs");
    const os = await import("os");
    const path = await import("path");
    const sharp = (await import("sharp")).default;
    const { run } = await import("@/server/files/media");
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "acs-")), "C:", "Users", "O'Brien [x], y");
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    for (const [i, c] of ["#e11d48", "#2563eb"].entries()) {
      const f = path.join(dir, `img${i}.png`);
      await sharp({ create: { width: 1280, height: 720, channels: 3, background: c } }).png().toFile(f);
      files.push(f);
    }
    const titleFile = path.join(dir, "title.txt");
    fs.writeFileSync(titleFile, "Título: «prueba», 100%");
    const input = slideshowInput.parse({ assetIds: ["a", "b"], secondsPerImage: 1, kenBurns: false, transitionSec: 0.4 });
    const out = path.join(dir, "out.mp4");
    await run("ffmpeg", buildSlideshowArgs({ ...input, files, out, titleFile }), 60_000);
    expect(fs.statSync(out).size).toBeGreaterThan(1000);
  });
});
