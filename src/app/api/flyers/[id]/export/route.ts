import { z } from "zod";
import { db } from "@/server/db";
import { route, ok, parseJson, notFound } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { flyerDataSchema } from "@/lib/flyer";
import { renderFlyerPng, pngToPdf } from "@/server/flyer-render";
import { createAsset, serializeAsset } from "@/server/assets";
import { enforceRateLimit } from "@/server/rate-limit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ format: z.enum(["png", "pdf"]).default("png"), save: z.boolean().default(false) });

/** Exporta el flyer guardado a PNG o PDF (descarga) o lo guarda en la galería. */
export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  await enforceRateLimit(`flyer-export:${user.id}`, 30, 60);
  const { format, save } = await parseJson(req, schema);
  const flyer = await db.flyerDesign.findFirst({ where: { id: (await params).id, userId: user.id } });
  if (!flyer) throw notFound("Flyer no encontrado");
  const data = flyerDataSchema.parse(flyer.data);
  const png = await renderFlyerPng(user.id, flyer.templateId, data);
  if (save) {
    const asset = await createAsset({
      userId: user.id,
      projectId: flyer.projectId,
      data: png,
      mimeType: "image/png",
      source: "FLYER",
      title: flyer.name,
      metadata: { flyerId: flyer.id, templateId: flyer.templateId },
    });
    return ok({ asset: serializeAsset(asset) }, { status: 201 });
  }
  const name = encodeURIComponent(flyer.name.replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60) || "flyer");
  const body = format === "pdf" ? await pngToPdf(png) : png;
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "image/png",
      "Content-Disposition": `attachment; filename="${name}.${format}"; filename*=UTF-8''${name}.${format}`,
      "Content-Length": String(body.length),
    },
  });
});
