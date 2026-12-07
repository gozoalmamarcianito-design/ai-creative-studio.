/**
 * Motor de flyers: plantillas + renderizador SVG puro.
 * El mismo código genera la vista previa (navegador) y el archivo final
 * (servidor con sharp), garantizando que lo que se ve es lo que se exporta.
 */
import { z } from "zod";

export const FLYER_SIZES = {
  post: { w: 1080, h: 1080, label: "Post cuadrado (1080×1080)" },
  story: { w: 1080, h: 1920, label: "Historia / Reel (1080×1920)" },
  letter: { w: 1240, h: 1754, label: "Impreso A4 (1240×1754)" },
  landscape: { w: 1920, h: 1080, label: "Horizontal / Banner (1920×1080)" },
} as const;
export type FlyerSize = keyof typeof FLYER_SIZES;

export const FLYER_FONTS = {
  sans: { label: "Moderna (Inter)", css: "Inter, 'DejaVu Sans', Arial, sans-serif", widthFactor: 0.56 },
  serif: { label: "Elegante (Serif)", css: "'DejaVu Serif', Georgia, 'Times New Roman', serif", widthFactor: 0.6 },
  mono: { label: "Técnica (Mono)", css: "'JetBrains Mono', 'DejaVu Sans Mono', monospace", widthFactor: 0.62 },
} as const;
export type FlyerFont = keyof typeof FLYER_FONTS;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido");

export const flyerDataSchema = z.object({
  size: z.enum(["post", "story", "letter", "landscape"]),
  title: z.string().max(120),
  subtitle: z.string().max(200),
  body: z.string().max(600),
  cta: z.string().max(60),
  footer: z.string().max(160),
  font: z.enum(["sans", "serif", "mono"]),
  palette: z.object({ primary: hex, secondary: hex, text: hex, background: hex }),
  backgroundAssetId: z.string().max(50).nullable(),
  logoAssetId: z.string().max(50).nullable(),
  overlayOpacity: z.number().min(0).max(1),
});
export type FlyerData = z.infer<typeof flyerDataSchema>;

export interface FlyerTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  defaults: FlyerData;
}

const base = (over: Partial<FlyerData> & { palette: FlyerData["palette"] }): FlyerData => ({
  size: "post",
  title: "Tu título aquí",
  subtitle: "Un subtítulo atractivo",
  body: "Sábado 20 de junio · 21:00 h\nCentro Cultural de la Ciudad",
  cta: "Reserva ya",
  footer: "www.tusitio.com · @tumarca",
  font: "sans",
  backgroundAssetId: null,
  logoAssetId: null,
  overlayOpacity: 0.55,
  ...over,
});

export const FLYER_TEMPLATES: FlyerTemplate[] = [
  {
    id: "neon-event",
    name: "Evento Neón",
    category: "Eventos",
    description: "Imagen a sangre con degradado y titular grande. Ideal para conciertos y fiestas.",
    defaults: base({ title: "NOCHE ELECTRÓNICA", subtitle: "Los mejores DJs en vivo", cta: "Entradas", palette: { primary: "#d946ef", secondary: "#22d3ee", text: "#ffffff", background: "#0b0614" } }),
  },
  {
    id: "bold-sale",
    name: "Oferta Impactante",
    category: "Promociones",
    description: "Bloque de color con titular enorme. Perfecto para rebajas y lanzamientos.",
    defaults: base({ title: "50% DTO.", subtitle: "Sólo este fin de semana", body: "En toda la colección de verano.\nHasta agotar existencias.", cta: "Compra ahora", palette: { primary: "#ef4444", secondary: "#facc15", text: "#ffffff", background: "#111827" } }),
  },
  {
    id: "minimal-elegant",
    name: "Minimal Elegante",
    category: "Corporativo",
    description: "Fondo claro, imagen enmarcada y tipografía serif. Para invitaciones y marcas premium.",
    defaults: base({ font: "serif", title: "Gala Anual", subtitle: "Una velada inolvidable", cta: "Confirmar asistencia", overlayOpacity: 0, palette: { primary: "#1f2937", secondary: "#b45309", text: "#1f2937", background: "#f7f3ec" } }),
  },
  {
    id: "corporate-split",
    name: "Corporativo Dividido",
    category: "Corporativo",
    description: "Columna de color con información y la imagen a un lado. Para conferencias y webinars.",
    defaults: base({ size: "landscape", title: "Cumbre de Innovación 2026", subtitle: "Tecnología, IA y negocio", body: "12 de marzo · 09:00 h\nAuditorio Central · Entrada libre", cta: "Regístrate", palette: { primary: "#1d4ed8", secondary: "#38bdf8", text: "#ffffff", background: "#0f172a" } }),
  },
  {
    id: "party-diagonal",
    name: "Fiesta Diagonal",
    category: "Eventos",
    description: "Franja diagonal dinámica sobre la imagen. Energía para fiestas y deportes.",
    defaults: base({ title: "SUMMER PARTY", subtitle: "Pool · Música · Cócteles", cta: "Únete", palette: { primary: "#f97316", secondary: "#fde047", text: "#ffffff", background: "#1c1917" } }),
  },
  {
    id: "restaurant",
    name: "Restaurante",
    category: "Gastronomía",
    description: "Imagen circular y lista de platos. Para menús, aperturas y promociones gastronómicas.",
    defaults: base({ font: "serif", size: "letter", title: "Menú de Temporada", subtitle: "Cocina de autor", body: "Entrante · Burrata con tomates asados\nPrincipal · Risotto de setas\nPostre · Tarta de limón\nBebida incluida", cta: "Reserva: 555 123 456", overlayOpacity: 0, palette: { primary: "#14532d", secondary: "#ca8a04", text: "#1c1917", background: "#fefce8" } }),
  },
];

export function getTemplate(id: string): FlyerTemplate {
  return FLYER_TEMPLATES.find((t) => t.id === id) ?? FLYER_TEMPLATES[0];
}

// ---------------------------------------------------------------- utilidades

export function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Divide un texto en líneas que caben en `maxWidth` (aproximación por ancho medio de carácter). */
export function wrapText(text: string, maxWidth: number, fontSize: number, widthFactor = 0.56): string[] {
  const maxChars = Math.max(4, Math.floor(maxWidth / (fontSize * widthFactor)));
  const lines: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length <= maxChars) line = candidate;
      else {
        if (line) lines.push(line);
        // Palabras más largas que la línea se cortan.
        let w = word;
        while (w.length > maxChars) {
          lines.push(w.slice(0, maxChars));
          w = w.slice(maxChars);
        }
        line = w;
      }
    }
    lines.push(line);
  }
  return lines.filter((l, i, arr) => l !== "" || (i > 0 && i < arr.length - 1));
}

/** Ajusta el tamaño de letra para que el texto quepa en `maxLines` líneas. */
export function fitText(text: string, maxWidth: number, startSize: number, maxLines: number, minSize: number, widthFactor: number) {
  let size = startSize;
  let lines = wrapText(text, maxWidth, size, widthFactor);
  const longest = Math.max(0, ...text.split(/\s+/).map((w) => w.length));
  const breaksWord = (sz: number) => longest > Math.max(4, Math.floor(maxWidth / (sz * widthFactor)));
  // Primero evita partir palabras (permitiendo bajar hasta el 55 %), luego ajusta el número de líneas.
  while (breaksWord(size) && size > startSize * 0.55) {
    size = Math.round(size * 0.93);
    lines = wrapText(text, maxWidth, size, widthFactor);
  }
  while (lines.length > maxLines && size > minSize) {
    size = Math.max(minSize, Math.round(size * 0.9));
    lines = wrapText(text, maxWidth, size, widthFactor);
  }
  return { size, lines: lines.slice(0, Math.max(maxLines, 1)) };
}

interface TextOpts {
  x: number;
  y: number;
  size: number;
  lines: string[];
  fill: string;
  weight?: number;
  anchor?: "start" | "middle" | "end";
  family: string;
  lineHeight?: number;
  letterSpacing?: number;
  opacity?: number;
}
function textBlock(o: TextOpts): string {
  const lh = o.lineHeight ?? 1.15;
  const tspans = o.lines.map((l, i) => `<tspan x="${o.x}" dy="${i === 0 ? 0 : (o.size * lh).toFixed(1)}">${escapeXml(l)}</tspan>`).join("");
  return `<text x="${o.x}" y="${o.y}" font-family="${escapeXml(o.family)}" font-size="${o.size}" font-weight="${o.weight ?? 400}" fill="${o.fill}" text-anchor="${o.anchor ?? "start"}"${o.letterSpacing ? ` letter-spacing="${o.letterSpacing}"` : ""}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ""}>${tspans}</text>`;
}
const blockHeight = (lines: string[], size: number, lh = 1.15) => (lines.length ? size + (lines.length - 1) * size * lh : 0);

/** Factor de ancho medio por carácter, ajustado por peso y mayúsculas. */
export function charFactor(text: string, base: number, weight = 400): number {
  const letters = text.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, "");
  const upper = letters ? letters.replace(/[^A-ZÁÉÍÓÚÑÜ]/g, "").length / letters.length : 0;
  return base + (weight >= 800 ? 0.05 : weight >= 600 ? 0.025 : 0) + upper * 0.12;
}

type StackItem =
  | { kind: "text"; text: string; size: number; weight?: number; fill: string; maxLines: number; lh?: number; letterSpacing?: number; opacity?: number }
  | { kind: "pill"; label: string; size: number; bg: string; fg: string; outline?: boolean }
  | { kind: "rule"; width: number; color: string; thickness: number }
  | { kind: "dot"; r: number; color: string }
  | { kind: "gap"; h: number };

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
  align: "start" | "middle";
  valign: "top" | "center" | "bottom";
}

/**
 * Apila bloques verticalmente dentro de un área. Si no caben, reduce la
 * escala de todos los elementos hasta que encajan (sin solapamientos).
 */
function stack(items: StackItem[], area: Area, family: string, wf: number): string {
  type Placed = { item: StackItem; h: number; lines?: string[]; size?: number; pw?: number };
  let scale = 1;
  let placed: Placed[] = [];
  let total = 0;
  for (let iter = 0; iter < 14; iter++) {
    placed = [];
    total = 0;
    for (const it of items) {
      if (it.kind === "gap") {
        placed.push({ item: it, h: it.h * scale });
      } else if (it.kind === "text") {
        if (!it.text.trim()) continue;
        const f = charFactor(it.text, wf, it.weight) + (it.letterSpacing ? it.letterSpacing / it.size : 0);
        const fit = fitText(it.text, area.w, Math.max(8, Math.round(it.size * scale)), it.maxLines, Math.max(8, Math.round(it.size * scale * 0.7)), f);
        placed.push({ item: it, h: blockHeight(fit.lines, fit.size, it.lh ?? 1.15), lines: fit.lines, size: fit.size });
      } else if (it.kind === "pill") {
        if (!it.label.trim()) continue;
        const size = Math.max(8, it.size * scale);
        const label = it.outline ? it.label.toUpperCase() : it.label;
        const pw = Math.min(area.w, label.length * size * charFactor(label, wf, 700) + size * 2.4);
        placed.push({ item: { ...it, label }, h: size * 2.2, size, pw });
      } else if (it.kind === "rule") {
        placed.push({ item: it, h: it.thickness });
      } else {
        placed.push({ item: it, h: it.r * 2 });
      }
      total += placed[placed.length - 1].h;
    }
    // Elimina huecos sobrantes al inicio/fin
    while (placed.length && placed[placed.length - 1].item.kind === "gap") total -= placed.pop()!.h;
    if (total <= area.h || scale < 0.45) break;
    scale *= 0.9;
  }
  let y = area.valign === "top" ? area.y : area.valign === "bottom" ? area.y + area.h - total : area.y + (area.h - total) / 2;
  const cx = area.align === "middle" ? area.x + area.w / 2 : area.x;
  const out: string[] = [];
  for (const p of placed) {
    const it = p.item;
    if (it.kind === "text" && p.lines && p.size) {
      out.push(textBlock({ x: cx, y: y + p.size * 0.8, size: p.size, lines: p.lines, fill: it.fill, weight: it.weight, anchor: area.align, family, lineHeight: it.lh, letterSpacing: it.letterSpacing, opacity: it.opacity }));
    } else if (it.kind === "pill" && p.size && p.pw) {
      const left = area.align === "middle" ? cx - p.pw / 2 : cx;
      out.push(
        it.outline
          ? `<rect x="${left}" y="${y}" width="${p.pw}" height="${p.h}" fill="none" stroke="${it.bg}" stroke-width="${Math.max(1.5, p.size * 0.1)}"/>`
          : `<rect x="${left}" y="${y}" width="${p.pw}" height="${p.h}" rx="${p.h / 2}" fill="${it.bg}"/>`,
      );
      out.push(textBlock({ x: left + p.pw / 2, y: y + p.h / 2 + p.size * 0.36, size: Math.round(p.size), lines: [it.label], fill: it.outline ? it.bg : it.fg, weight: 700, anchor: "middle", family, letterSpacing: it.outline ? p.size * 0.08 : undefined }));
    } else if (it.kind === "rule") {
      const left = area.align === "middle" ? cx - it.width / 2 : cx;
      out.push(`<rect x="${left}" y="${y}" width="${it.width}" height="${it.thickness}" rx="${it.thickness / 2}" fill="${it.color}"/>`);
    } else if (it.kind === "dot") {
      out.push(`<circle cx="${area.align === "middle" ? cx : cx + it.r}" cy="${y + it.r}" r="${it.r}" fill="${it.color}"/>`);
    }
    y += p.h;
  }
  return out.join("");
}

export interface RenderAssets {
  backgroundHref?: string | null;
  logoHref?: string | null;
}

/** Genera el SVG completo de un flyer. */
export function renderFlyerSvg(templateId: string, d: FlyerData, assets: RenderAssets = {}): { svg: string; width: number; height: number } {
  const { w: W, h: H } = FLYER_SIZES[d.size];
  const font = FLYER_FONTS[d.font];
  const F = font.css;
  const wf = font.widthFactor;
  const p = d.palette;
  const u = Math.min(W, H) / 100; // unidad relativa
  const pad = u * 7;
  const wide = W > H * 1.2;
  const bgImg = assets.backgroundHref;
  const parts: string[] = [];
  const defs: string[] = [];
  const media = (x: number, y: number, w: number, h: number) =>
    bgImg ? `<image href="${escapeXml(bgImg)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#ph)"/>`;
  defs.push(`<linearGradient id="ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.primary}"/><stop offset="1" stop-color="${p.secondary}"/></linearGradient>`);
  const footer = (x: number, y: number, anchor: "start" | "middle" | "end", fill: string, opacity = 0.8) =>
    d.footer ? textBlock({ x, y, size: Math.round(u * 2.4), lines: [d.footer], fill, weight: 500, anchor, family: F, opacity }) : "";
  const bodySize = u * 3.5;

  parts.push(`<rect width="${W}" height="${H}" fill="${p.background}"/>`);
  const tpl = getTemplate(templateId).id;

  if (tpl === "neon-event") {
    parts.push(media(0, 0, W, H));
    defs.push(`<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.2" stop-color="${p.background}" stop-opacity="0"/><stop offset="0.95" stop-color="${p.background}" stop-opacity="${Math.min(1, d.overlayOpacity + 0.4)}"/></linearGradient>`);
    parts.push(`<rect width="${W}" height="${H}" fill="${p.background}" opacity="${d.overlayOpacity * 0.45}"/><rect width="${W}" height="${H}" fill="url(#shade)"/>`);
    parts.push(
      stack(
        [
          { kind: "rule", width: u * 14, color: p.secondary, thickness: u * 1.2 },
          { kind: "gap", h: u * 3 },
          { kind: "text", text: d.title, size: u * 12, weight: 900, fill: p.text, maxLines: 3, lh: 1.02 },
          { kind: "gap", h: u * 2.5 },
          { kind: "text", text: d.subtitle, size: u * 5, weight: 700, fill: p.primary, maxLines: 2 },
          { kind: "gap", h: u * 3 },
          { kind: "text", text: d.body, size: bodySize, weight: 500, fill: p.text, maxLines: 5, lh: 1.35, opacity: 0.92 },
          { kind: "gap", h: u * 4 },
          { kind: "pill", label: d.cta, size: u * 3.4, bg: p.primary, fg: p.text },
        ],
        { x: pad, y: wide ? pad * 1.5 : H * 0.3, w: wide ? W * 0.6 : W - pad * 2, h: (wide ? H - pad * 1.5 : H * 0.7) - pad, align: "start", valign: "bottom" },
        F,
        wf,
      ),
    );
    parts.push(footer(W - pad, u * 6, "end", p.text));
  } else if (tpl === "party-diagonal") {
    parts.push(media(0, 0, W, H));
    parts.push(`<rect width="${W}" height="${H}" fill="${p.background}" opacity="${d.overlayOpacity * 0.5}"/>`);
    const bandTop = H * (wide ? 0.34 : 0.38);
    const tilt = H * 0.12;
    const thick = H * 0.24;
    parts.push(`<polygon points="0,${bandTop} ${W},${bandTop - tilt} ${W},${bandTop - tilt + thick} 0,${bandTop + thick}" fill="${p.primary}" opacity="0.94"/>`);
    const angle = (-Math.atan(tilt / W) * 180) / Math.PI;
    const centerY = bandTop - tilt / 2 + thick / 2;
    parts.push(
      `<g transform="rotate(${angle.toFixed(2)} ${W / 2} ${centerY})">` +
        stack([{ kind: "text", text: d.title, size: Math.min(u * 13, thick * 0.4), weight: 900, fill: p.text, maxLines: 2, lh: 1.02 }], { x: W * 0.08, y: centerY - thick * 0.42, w: W * 0.84, h: thick * 0.84, align: "middle", valign: "center" }, F, wf) +
        `</g>`,
    );
    parts.push(stack([{ kind: "text", text: d.subtitle, size: u * 5, weight: 800, fill: p.secondary, maxLines: 2 }], { x: pad, y: pad, w: W - pad * 2, h: bandTop - tilt - pad * 1.5, align: "middle", valign: "top" }, F, wf));
    const top = bandTop + thick + u * 4;
    parts.push(
      stack(
        [
          { kind: "text", text: d.body, size: bodySize, weight: 600, fill: p.text, maxLines: 4, lh: 1.35 },
          { kind: "gap", h: u * 3.5 },
          { kind: "pill", label: d.cta, size: u * 3.4, bg: p.secondary, fg: p.background },
        ],
        { x: pad, y: top, w: W - pad * 2, h: H - top - pad - u * 3, align: "middle", valign: "center" },
        F,
        wf,
      ),
    );
    parts.push(footer(W / 2, H - u * 3, "middle", p.text));
  } else if (tpl === "bold-sale") {
    const block = wide ? { x: W * 0.5, y: 0, w: W * 0.5, h: H } : { x: 0, y: H * 0.5, w: W, h: H * 0.5 };
    parts.push(wide ? media(0, 0, W * 0.5, H) : media(0, 0, W, H * 0.5));
    parts.push(`<rect x="${block.x}" y="${block.y}" width="${block.w}" height="${block.h}" fill="${p.primary}"/>`);
    if (!wide) parts.push(`<polygon points="0,${block.y + 1} ${W},${block.y - u * 6} ${W},${block.y + 1}" fill="${p.primary}"/>`);
    else parts.push(`<polygon points="${block.x + 1},0 ${block.x - u * 6},${H} ${block.x + 1},${H}" fill="${p.primary}"/>`);
    parts.push(
      stack(
        [
          { kind: "text", text: d.title, size: u * 16, weight: 900, fill: p.text, maxLines: 2, lh: 1 },
          { kind: "gap", h: u * 2.5 },
          { kind: "text", text: d.subtitle, size: u * 5, weight: 800, fill: p.secondary, maxLines: 2 },
          { kind: "gap", h: u * 2.5 },
          { kind: "text", text: d.body, size: u * 3.4, weight: 500, fill: p.text, maxLines: 4, lh: 1.35 },
          { kind: "gap", h: u * 4 },
          { kind: "pill", label: d.cta, size: u * 3.6, bg: p.secondary, fg: p.background },
        ],
        { x: block.x + pad, y: block.y + u * 6, w: block.w - pad * 2, h: block.h - u * 6 - pad - u * 2, align: "middle", valign: "center" },
        F,
        wf,
      ),
    );
    parts.push(footer(block.x + block.w / 2, H - u * 2.8, "middle", p.text));
    const bx = (wide ? W * 0.5 : W) - pad - u * 6;
    parts.push(`<circle cx="${bx}" cy="${pad + u * 6}" r="${u * 9}" fill="${p.secondary}"/>`);
    parts.push(textBlock({ x: bx, y: pad + u * 7.5, size: Math.round(u * 4.2), lines: ["¡YA!"], fill: p.background, weight: 900, anchor: "middle", family: F }));
  } else if (tpl === "minimal-elegant") {
    const frame = wide ? { x: pad, y: pad, w: W * 0.5 - pad * 1.5, h: H - pad * 2 } : { x: pad, y: pad, w: W - pad * 2, h: H * (d.size === "story" ? 0.42 : 0.44) };
    defs.push(`<clipPath id="frame"><rect x="${frame.x}" y="${frame.y}" width="${frame.w}" height="${frame.h}" rx="${u * 1.5}"/></clipPath>`);
    parts.push(`<g clip-path="url(#frame)">${media(frame.x, frame.y, frame.w, frame.h)}<rect x="${frame.x}" y="${frame.y}" width="${frame.w}" height="${frame.h}" fill="${p.background}" opacity="${d.overlayOpacity * 0.4}"/></g>`);
    const area: Area = wide
      ? { x: W * 0.5 + pad, y: pad, w: W * 0.5 - pad * 2, h: H - pad * 2 - u * 4, align: "middle", valign: "center" }
      : { x: pad * 1.5, y: frame.y + frame.h + u * 5, w: W - pad * 3, h: H - frame.y - frame.h - u * 5 - pad - u * 3, align: "middle", valign: "center" };
    parts.push(
      stack(
        [
          { kind: "text", text: d.title, size: u * 9.5, weight: 700, fill: p.text, maxLines: 2 },
          { kind: "gap", h: u * 2.5 },
          { kind: "rule", width: u * 20, color: p.secondary, thickness: u * 0.3 },
          { kind: "gap", h: u * 2.5 },
          { kind: "text", text: d.subtitle, size: u * 4, weight: 400, fill: p.secondary, maxLines: 2, letterSpacing: u * 0.2 },
          { kind: "gap", h: u * 2.5 },
          { kind: "text", text: d.body, size: u * 3.1, fill: p.text, maxLines: 5, lh: 1.4, opacity: 0.85 },
          { kind: "gap", h: u * 4 },
          { kind: "pill", label: d.cta, size: u * 2.8, bg: p.primary, fg: p.background, outline: true },
        ],
        area,
        F,
        wf,
      ),
    );
    parts.push(footer(wide ? W * 0.75 : W / 2, H - pad * 0.55, "middle", p.text, 0.6));
  } else if (tpl === "corporate-split") {
    const colW = wide ? W * 0.45 : W;
    const top = wide ? 0 : H * 0.4;
    if (wide) {
      parts.push(media(colW, 0, W - colW, H));
      parts.push(`<rect x="${colW}" width="${W - colW}" height="${H}" fill="${p.background}" opacity="${d.overlayOpacity * 0.4}"/>`);
    } else parts.push(media(0, 0, W, top));
    parts.push(`<rect x="0" y="${top}" width="${colW}" height="${H - top}" fill="${p.primary}"/>`);
    parts.push(`<rect x="0" y="${top}" width="${u * 1.6}" height="${H - top}" fill="${p.secondary}"/>`);
    parts.push(
      stack(
        [
          { kind: "text", text: (d.footer.split("·")[0] ?? "").trim().toUpperCase(), size: u * 2.4, weight: 700, fill: p.secondary, maxLines: 1, letterSpacing: u * 0.25 },
          { kind: "gap", h: u * 3 },
          { kind: "text", text: d.title, size: u * 9, weight: 800, fill: p.text, maxLines: 4, lh: 1.08 },
          { kind: "gap", h: u * 3 },
          { kind: "text", text: d.subtitle, size: u * 4.2, weight: 600, fill: p.secondary, maxLines: 2 },
          { kind: "gap", h: u * 3 },
          { kind: "text", text: d.body, size: u * 3.3, fill: p.text, maxLines: 5, lh: 1.4, opacity: 0.9 },
          { kind: "gap", h: u * 4 },
          { kind: "pill", label: d.cta, size: u * 3.2, bg: p.secondary, fg: p.background },
        ],
        { x: pad, y: top + pad, w: colW - pad * 2, h: H - top - pad * 2 - u * 3, align: "start", valign: "center" },
        F,
        wf,
      ),
    );
    parts.push(footer(pad, H - u * 3, "start", p.text, 0.7));
  } else {
    // restaurant
    const r = wide ? H * 0.3 : Math.min(W * 0.24, H * 0.17);
    const cx = wide ? W * 0.28 : W / 2;
    const cy = wide ? H / 2 : pad + r + u * 3;
    defs.push(`<clipPath id="circle"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`);
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r + u * 1.6}" fill="${p.secondary}"/>`);
    parts.push(`<g clip-path="url(#circle)">${media(cx - r, cy - r, r * 2, r * 2)}</g>`);
    const items: StackItem[] = [
      { kind: "text", text: d.title, size: u * 8.5, weight: 700, fill: p.primary, maxLines: 2 },
      { kind: "gap", h: u * 1.5 },
      { kind: "text", text: d.subtitle, size: u * 3.8, fill: p.secondary, maxLines: 1, letterSpacing: u * 0.3 },
      { kind: "gap", h: u * 4 },
    ];
    d.body
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 8)
      .forEach((line, i, arr) => {
        items.push({ kind: "text", text: line, size: u * 3.2, fill: p.text, maxLines: 2, lh: 1.3 });
        if (i < arr.length - 1) items.push({ kind: "gap", h: u * 1.6 }, { kind: "dot", r: u * 0.4, color: p.secondary }, { kind: "gap", h: u * 1.6 });
      });
    items.push({ kind: "gap", h: u * 4.5 }, { kind: "pill", label: d.cta, size: u * 3, bg: p.primary, fg: p.background });
    const area: Area = wide
      ? { x: W * 0.52, y: pad, w: W * 0.48 - pad, h: H - pad * 2 - u * 3, align: "middle", valign: "center" }
      : { x: pad * 1.25, y: cy + r + u * 5, w: W - pad * 2.5, h: H - (cy + r + u * 5) - pad - u * 3, align: "middle", valign: "center" };
    parts.push(stack(items, area, F, wf));
    parts.push(footer(wide ? area.x + area.w / 2 : W / 2, H - pad * 0.55, "middle", p.text, 0.7));
    parts.push(`<rect x="${u * 2}" y="${u * 2}" width="${W - u * 4}" height="${H - u * 4}" fill="none" stroke="${p.secondary}" stroke-width="${u * 0.3}"/>`);
  }

  if (assets.logoHref) {
    const s = u * 14;
    parts.push(`<image href="${escapeXml(assets.logoHref)}" x="${u * 4}" y="${u * 4}" width="${s}" height="${s}" preserveAspectRatio="xMinYMin meet"/>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs.join("")}</defs>${parts.join("")}</svg>`;
  return { svg, width: W, height: H };
}
