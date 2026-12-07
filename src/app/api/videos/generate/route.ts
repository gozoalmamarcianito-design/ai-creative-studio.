import { z } from "zod";
import { route, ok, parseJson, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { resolveProvider } from "@/server/ai/registry";
import { enqueueJob, serializeJob } from "@/server/jobs/queue";
import { videoGenerateInput } from "@/server/jobs/schemas";
import { assertCanGenerate } from "@/server/quota";
import { getOwnedAsset } from "@/server/assets";

const schema = videoGenerateInput.extend({ provider: z.string().max(30).optional(), projectId: z.string().max(50).nullish() });

/** Video con IA (texto→video o imagen→video). Cuenta como 5 generaciones de la cuota. */
export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseJson(req, schema);
  if (body.assetId) {
    const a = await getOwnedAsset(user.id, body.assetId);
    if (a.kind !== "IMAGE") throw badRequest("La referencia debe ser una imagen");
  }
  await assertCanGenerate(user, 5);
  const provider = await resolveProvider("video", body.provider);
  const job = await enqueueJob({
    userId: user.id,
    type: "VIDEO_GENERATE",
    provider: provider.id,
    model: provider.model?.("video"),
    projectId: body.projectId,
    maxAttempts: 2,
    input: videoGenerateInput.parse(body),
  });
  return ok({ job: serializeJob(job) }, { status: 202 });
});
