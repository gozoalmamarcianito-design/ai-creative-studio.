import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { db } from "./db";
import { readAsset } from "./assets";
import { FLYER_SIZES, renderFlyerSvg, type FlyerData } from "@/lib/flyer";

async function dataUri(userId: string, assetId: string | null, maxW: number, maxH: number): Promise<string | null> {
  if (!assetId) return null;
  const a = await db.asset.findFirst({ where: { id: assetId, userId, kind: "IMAGE" } });
  if (!a) return null;
  const buf = await sharp(await readAsset(a)).resize(maxW, maxH, { fit: "outside", withoutEnlargement: true }).png().toBuffer();
  return `data:image/png;base64,${buf.toString("base64")}`;
}

/** Renderiza un flyer a PNG en el servidor (mismo SVG que la vista previa). */
export async function renderFlyerPng(userId: string, templateId: string, data: FlyerData): Promise<Buffer> {
  const { w, h } = FLYER_SIZES[data.size];
  const [backgroundHref, logoHref] = await Promise.all([dataUri(userId, data.backgroundAssetId, w, h), dataUri(userId, data.logoAssetId, 400, 400)]);
  const { svg } = renderFlyerSvg(templateId, data, { backgroundHref, logoHref });
  return sharp(Buffer.from(svg), { limitInputPixels: 50_000_000 }).png().toBuffer();
}

export async function pngToPdf(png: Buffer): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const img = await pdf.embedPng(png);
  // 96 ppp → puntos PDF (72 por pulgada)
  const page = pdf.addPage([img.width * 0.75, img.height * 0.75]);
  page.drawImage(img, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
  pdf.setTitle("Flyer — AI Creative Studio");
  pdf.setCreator("AI Creative Studio");
  return Buffer.from(await pdf.save());
}
