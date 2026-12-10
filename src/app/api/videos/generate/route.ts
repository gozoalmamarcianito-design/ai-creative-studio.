import { z } from "zod";
import { route, ok, parseJson, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { resolveProvider } from "@/server/ai/registry";
import { enqueueJob, serializeJob } from "@/server/jobs/queue";
import { videoGenerateInput } from "@/server/jobs/schemas";
import { assertCanGenerate } from "@/server/quota";
import { assertOwnedImages, getOwnedAsset } from "@/server/assets";
import { db } from "@/server/db";

const schema = videoGenerateInput.extend({ provider: z.string().max(30).optional(), projectId: z.string().max(50).nullish(), styleId: z.string().max(50).nullish() });

/** Video con IA (texto→video o imagen→video). Cuenta como 5 generaciones de la cuota. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseJson(req, schema);
  if (body.assetId) {
    const a = await getOwnedAsset(user.id, body.assetId);
    if (a.kind !== "IMAGE") throw badRequest("La referencia debe ser una imagen");
  }
  await assertOwnedImages(user.id, body.referenceAssetIds);
  await assertCanGenerate(user, 5);
  const provider = await resolveProvider("video", body.provider);
  // Aplica el estilo artístico elegido al prompt (texto→video).
  let prompt = body.prompt;
  if (body.styleId) {
    const style = await db.stylePreset.findFirst({ where: { id: body.styleId, isActive: true } });
    if (style) prompt = `${prompt}, ${style.promptSuffix}`.slice(0, 2000);
  }
  const job = await enqueueJob({
    userId: user.id,
    type: "VIDEO_GENERATE",
    provider: provider.id,
    model: provider.model?.("video"),
    projectId: body.projectId,
    maxAttempts: 2,
    input: videoGenerateInput.parse({ ...body, prompt }),
  });
  return ok({ job: serializeJob(job) }, { status: 202 });
});
