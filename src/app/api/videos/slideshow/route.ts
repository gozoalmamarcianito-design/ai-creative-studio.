import { z } from "zod";
import { db } from "@/server/db";
import { route, ok, parseJson, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { enqueueJob, serializeJob } from "@/server/jobs/queue";
import { slideshowInput } from "@/server/jobs/schemas";
import { assertCanGenerate } from "@/server/quota";

const schema = slideshowInput.extend({ projectId: z.string().max(50).nullish() });

/** Video presentación renderizado localmente con ffmpeg (no consume cuota de IA). */
export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseJson(req, schema);
  const count = await db.asset.count({ where: { id: { in: body.assetIds }, userId: user.id, kind: "IMAGE" } });
  if (count !== new Set(body.assetIds).size) throw badRequest("Alguna imagen seleccionada no existe o no te pertenece");
  await assertCanGenerate(user, 0, false);
  const job = await enqueueJob({
    userId: user.id,
    type: "VIDEO_SLIDESHOW",
    provider: "local",
    model: "ffmpeg",
    projectId: body.projectId,
    maxAttempts: 1,
    input: slideshowInput.parse(body),
  });
  return ok({ job: serializeJob(job) }, { status: 202 });
});
