import { z } from "zod";
import { db } from "@/server/db";
import { route, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { resolveProvider } from "@/server/ai/registry";
import { enqueueJob, serializeJob } from "@/server/jobs/queue";
import { imageGenerateInput } from "@/server/jobs/schemas";
import { assertCanGenerate } from "@/server/quota";
import { assertOwnedImages } from "@/server/assets";

const schema = imageGenerateInput.extend({ provider: z.string().max(30).optional(), projectId: z.string().max(50).nullish() });

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseJson(req, schema);
  await assertOwnedImages(user.id, body.referenceAssetIds);
  await assertCanGenerate(user, 1);
  const provider = await resolveProvider("imageGenerate", body.provider);

  // Aplica el estilo artístico elegido al prompt.
  let prompt = body.prompt;
  let negativePrompt = body.negativePrompt;
  if (body.styleId) {
    const style = await db.stylePreset.findFirst({ where: { id: body.styleId, isActive: true } });
    if (style) {
      prompt = `${prompt}, ${style.promptSuffix}`;
      negativePrompt = [negativePrompt, style.negativePrompt].filter(Boolean).join(", ") || undefined;
    }
  }
  const job = await enqueueJob({
    userId: user.id,
    type: "IMAGE_GENERATE",
    provider: provider.id,
    model: provider.model?.("imageGenerate"),
    projectId: body.projectId,
    input: { ...imageGenerateInput.parse({ ...body, prompt, negativePrompt }), originalPrompt: body.prompt },
  });
  return ok({ job: serializeJob(job) }, { status: 202 });
});
