/** Utilidades puras del editor (ejecutadas en el navegador). */

export interface Adjustments {
  brightness: number; // %
  contrast: number; // %
  saturate: number; // %
  hue: number; // grados
  blur: number; // px
  grayscale: number; // %
  sepia: number; // %
  invert: number; // %
}

export const DEFAULT_ADJ: Adjustments = { brightness: 100, contrast: 100, saturate: 100, hue: 0, blur: 0, grayscale: 0, sepia: 0, invert: 0 };

export const FILTER_PRESETS: { name: string; adj: Partial<Adjustments> }[] = [
  { name: "Original", adj: {} },
  { name: "Vívido", adj: { saturate: 145, contrast: 112 } },
  { name: "B/N", adj: { grayscale: 100, contrast: 115 } },
  { name: "Sepia", adj: { sepia: 80, contrast: 105 } },
  { name: "Frío", adj: { hue: 200, saturate: 90 } },
  { name: "Cálido", adj: { sepia: 25, saturate: 120, brightness: 105 } },
  { name: "Drama", adj: { contrast: 140, brightness: 92, saturate: 80 } },
  { name: "Suave", adj: { contrast: 85, brightness: 110, blur: 0.5 } },
];

export function filterString(a: Adjustments): string {
  return `brightness(${a.brightness}%) contrast(${a.contrast}%) saturate(${a.saturate}%) hue-rotate(${a.hue}deg) blur(${a.blur}px) grayscale(${a.grayscale}%) sepia(${a.sepia}%) invert(${a.invert}%)`;
}

export const isDefaultAdj = (a: Adjustments) => (Object.keys(DEFAULT_ADJ) as (keyof Adjustments)[]).every((k) => a[k] === DEFAULT_ADJ[k]);

export interface TextLayer {
  id: string;
  text: string;
  x: number; // 0..1 relativo
  y: number; // 0..1 relativo
  size: number; // relativo al ancho (0.02..0.3)
  color: string;
  font: string;
  bold: boolean;
  shadow: boolean;
  align: CanvasTextAlign;
}

export const FONTS = [
  { value: "Inter, Arial, sans-serif", label: "Inter" },
  { value: "Georgia, 'DejaVu Serif', serif", label: "Serif" },
  { value: "'JetBrains Mono', monospace", label: "Mono" },
  { value: "Impact, 'Arial Black', sans-serif", label: "Impacto" },
  { value: "'Brush Script MT', cursive", label: "Caligrafía" },
];

export function drawText(ctx: CanvasRenderingContext2D, layer: TextLayer, w: number, h: number) {
  const px = Math.max(8, layer.size * w);
  ctx.save();
  ctx.font = `${layer.bold ? "700" : "400"} ${px}px ${layer.font}`;
  ctx.fillStyle = layer.color;
  ctx.textAlign = layer.align;
  ctx.textBaseline = "middle";
  if (layer.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = px * 0.15;
    ctx.shadowOffsetY = px * 0.05;
  }
  layer.text.split("\n").forEach((line, i, arr) => {
    ctx.fillText(line, layer.x * w, layer.y * h + (i - (arr.length - 1) / 2) * px * 1.15);
  });
  ctx.restore();
}

export function textBounds(ctx: CanvasRenderingContext2D, layer: TextLayer, w: number, h: number) {
  const px = Math.max(8, layer.size * w);
  ctx.save();
  ctx.font = `${layer.bold ? "700" : "400"} ${px}px ${layer.font}`;
  const lines = layer.text.split("\n");
  const width = Math.max(...lines.map((l) => ctx.measureText(l).width));
  ctx.restore();
  const height = lines.length * px * 1.15;
  const cx = layer.x * w;
  const left = layer.align === "center" ? cx - width / 2 : layer.align === "right" || layer.align === "end" ? cx - width : cx;
  return { x: left, y: layer.y * h - height / 2, w: width, h: height };
}

/** Rota o voltea una imagen y devuelve un canvas nuevo. */
export function transformCanvas(src: CanvasImageSource & { width: number; height: number }, op: "rotL" | "rotR" | "flipH" | "flipV"): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const rot = op === "rotL" || op === "rotR";
  c.width = rot ? src.height : src.width;
  c.height = rot ? src.width : src.height;
  const ctx = c.getContext("2d")!;
  ctx.translate(c.width / 2, c.height / 2);
  if (op === "rotR") ctx.rotate(Math.PI / 2);
  if (op === "rotL") ctx.rotate(-Math.PI / 2);
  if (op === "flipH") ctx.scale(-1, 1);
  if (op === "flipV") ctx.scale(1, -1);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

export function cropCanvas(src: CanvasImageSource, r: { x: number; y: number; w: number; h: number }): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(r.w));
  c.height = Math.max(1, Math.round(r.h));
  c.getContext("2d")!.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return c;
}

export function resizeCanvas(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, w, h);
  return c;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen"));
    img.src = src;
  });
}

export function toCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext("2d")!.drawImage(img, 0, 0);
  return c;
}

export const canvasToBlob = (c: HTMLCanvasElement, type = "image/png", quality = 0.92) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo exportar"))), type, quality));
