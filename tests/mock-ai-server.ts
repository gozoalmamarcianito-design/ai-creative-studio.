/**
 * SERVIDOR SIMULADO SÓLO PARA PRUEBAS AUTOMATIZADAS.
 * Imita las respuestas HTTP de OpenAI, Anthropic, Stability AI y Replicate
 * para verificar los adaptadores reales sin gastar créditos. Nunca se usa
 * en la aplicación: se activa apuntando las *_BASE_URL a este servidor.
 *
 *   npx tsx tests/mock-ai-server.ts   (puerto 4010)
 */
import http from "http";
import sharp from "sharp";
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync } from "fs";
import os from "os";
import path from "path";

const PORT = Number(process.env.MOCK_PORT ?? 4010);
export const calls: { method: string; url: string; auth?: string }[] = [];

async function png(color: string, w = 512, h = 512) {
  return sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
}

let video: Buffer | null = null;
function sampleVideo() {
  if (video) return video;
  const dir = mkdtempSync(path.join(os.tmpdir(), "mockvid-"));
  const out = path.join(dir, "v.mp4");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=24:duration=2", "-pix_fmt", "yuv420p", "-c:v", "libx264", out]);
  video = readFileSync(out);
  return video;
}

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

const json = (res: http.ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

const predictions = new Map<string, { polls: number; kind: "image" | "video" }>();

const server = http.createServer(async (req, res) => {
  const url = req.url ?? "/";
  calls.push({ method: req.method ?? "", url, auth: req.headers.authorization ? "present" : undefined });
  if (url === "/health") return json(res, 200, { ok: true });
  const body = await readBody(req);
  const auth = req.headers.authorization ?? req.headers["x-api-key"];
  if (!url.startsWith("/files/") && !auth) return json(res, 401, { error: { message: "missing key" } });

  try {
    // ---- OpenAI
    if (url === "/v1/images/generations") {
      const j = JSON.parse(body.toString());
      if (String(j.prompt).includes("FORBIDDEN")) return json(res, 400, { error: { message: "Your request was rejected by the safety system" } });
      const n = j.n ?? 1;
      const data = await Promise.all(Array.from({ length: n }, (_, i) => png(["#7c3aed", "#db2777", "#0891b2", "#16a34a"][i % 4]).then((b) => ({ b64_json: b.toString("base64") }))));
      return json(res, 200, { created: Date.now(), data });
    }
    if (url === "/v1/images/edits") {
      return json(res, 200, { data: [{ b64_json: (await png("#f59e0b")).toString("base64") }] });
    }
    if (url === "/v1/chat/completions") {
      const j = JSON.parse(body.toString());
      const wantsJson = !!j.response_format;
      const content = wantsJson
        ? JSON.stringify({ title: "Gran Apertura", subtitle: "Ven a celebrarlo", body: "Sábado 10:00", cta: "Te esperamos", imagePrompt: "festive storefront" })
        : "Un faro majestuoso sobre un acantilado al atardecer, olas doradas, luz cálida, alta definición";
      return json(res, 200, { choices: [{ message: { role: "assistant", content } }] });
    }
    // ---- Cloudflare Workers AI (formato de @cloudflare/workers-types)
    const cf = url.match(/^\/client\/v4\/accounts\/([^/]+)\/ai\/run\/(@cf\/.+)$/);
    if (cf) {
      const model = cf[2];
      const j = JSON.parse(body.toString());
      const fail = (m: string) => json(res, 400, { success: false, errors: [{ code: 3030, message: m }], messages: [], result: null });
      if (model === "@cf/black-forest-labs/flux-1-schnell") {
        if (typeof j.prompt !== "string" || (j.steps !== undefined && j.steps > 8)) return fail("invalid input");
        if (j.prompt.includes("FORBIDDEN")) return fail("NSFW content detected");
        const img = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#16a34a" } }).jpeg().toBuffer();
        return json(res, 200, { success: true, errors: [], messages: [], result: { image: img.toString("base64") } });
      }
      if (model === "@cf/runwayml/stable-diffusion-v1-5-inpainting") {
        if (!Array.isArray(j.image) || !Array.isArray(j.mask) || !j.prompt) return fail("image, mask and prompt are required");
        const w = j.width ?? 512, h = j.height ?? 512;
        if (w % 8 || h % 8) return fail("width/height must be multiples of 8");
        res.writeHead(200, { "Content-Type": "image/png" });
        return res.end(await png("#f97316", w, h));
      }
      if (model.startsWith("@cf/meta/llama")) {
        if (!Array.isArray(j.messages)) return fail("messages required");
        const sys = String(j.messages[0]?.content ?? "");
        const userMsg = String(j.messages[j.messages.length - 1]?.content ?? "");
        const response = userMsg.includes("FORBIDDEN")
          ? JSON.stringify(userMsg)
          : /flyer/i.test(sys)
          ? '{"title":"Gran apertura","subtitle":"Te esperamos","body":"Sábado 10:00","cta":"Ven ya","imagePrompt":"tienda moderna"}'
          : '"Un gato astronauta flotando sobre la Tierra, iluminación cinematográfica"';
        return json(res, 200, { success: true, errors: [], messages: [], result: { response } });
      }
      if (model === "@cf/llava-hf/llava-1.5-7b-hf") {
        if (!Array.isArray(j.image)) return fail("image required");
        return json(res, 200, { success: true, errors: [], messages: [], result: { description: "Una imagen de color uniforme." } });
      }
      return fail(`No such model ${model}`);
    }

    // ---- Anthropic
    if (url.startsWith("/v1/messages")) {
      const j = JSON.parse(body.toString());
      const sys = String(j.system ?? "");
      const text = sys.includes("JSON")
        ? '{"title":"Gran Apertura","subtitle":"Ven a celebrarlo con nosotros","body":"Sábado 10:00 · Calle Mayor 1","cta":"Te esperamos","imagePrompt":"festive storefront, confetti"}'
        : sys.includes("analista visual")
          ? "La imagen muestra un fondo de color violeta uniforme sin texto visible."
          : "Un faro majestuoso sobre un acantilado al atardecer, olas rompiendo, cielo dorado, iluminación cinematográfica";
      return json(res, 200, {
        id: "msg_mock",
        type: "message",
        role: "assistant",
        model: j.model,
        content: [{ type: "text", text }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 20 },
      });
    }
    // ---- Stability
    if (url.startsWith("/v2beta/stable-image/")) {
      res.writeHead(200, { "Content-Type": "image/png", "finish-reason": "SUCCESS" });
      return res.end(await png(url.includes("remove-background") ? "#ffffff" : "#22c55e"));
    }
    // ---- Replicate
    const m = url.match(/^\/v1\/models\/([^/]+)\/([^/]+)\/predictions$/);
    if (m && req.method === "POST") {
      const id = `pred_${Date.now()}`;
      const kind = m[2].includes("video") || m[1] === "minimax" ? "video" : "image";
      predictions.set(id, { polls: 0, kind });
      return json(res, 201, { id, status: "starting" });
    }
    const p = url.match(/^\/v1\/predictions\/(.+)$/);
    if (p) {
      const st = predictions.get(p[1]);
      if (!st) return json(res, 404, { detail: "not found" });
      st.polls++;
      if (st.polls < 2) return json(res, 200, { id: p[1], status: "processing" });
      const host = `http://localhost:${PORT}`;
      return json(res, 200, { id: p[1], status: "succeeded", output: st.kind === "video" ? `${host}/files/out.mp4` : [`${host}/files/out.png`] });
    }
    if (url === "/files/out.mp4") {
      res.writeHead(200, { "Content-Type": "video/mp4" });
      return res.end(sampleVideo());
    }
    if (url === "/files/out.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      return res.end(await png("#e11d48"));
    }
    json(res, 404, { error: { message: `mock: ruta no implementada ${url}` } });
  } catch (e) {
    json(res, 500, { error: { message: String(e) } });
  }
});

export const ready = new Promise<void>((r) => server.listen(PORT, () => { console.log(`Mock AI server en http://localhost:${PORT}`); r(); }));
export const closeMock = () => new Promise<void>((r) => server.close(() => r()));
