import { z } from "zod";
import { route, ok, parseJson, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { getOwnedAsset, readAsset } from "@/server/assets";
import { resolveProvider } from "@/server/ai/registry";
import { runText } from "@/server/ai/run";
import { enforceRateLimit } from "@/server/rate-limit";

type Ctx = { params: Promise<{ id: string }> };

/** Análisis multimodal de una imagen (descripción o pregunta concreta). */
export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  await enforceRateLimit(`text:${user.id}`, 20, 60);
  const { question, provider: requested } = await parseJson(req, z.object({ question: z.string().trim().max(500).optional(), provider: z.string().max(30).optional() }));
  const asset = await getOwnedAsset(user.id, (await params).id);
  if (asset.kind !== "IMAGE") throw badRequest("Sólo se pueden analizar imágenes");
  const provider = await resolveProvider("text", requested);
  const data = await readAsset(asset);
  const text = await runText(provider, (t) => t.describeImage({ data, mime: asset.mimeType }, question), user.id, "image.describe");
  return ok({ text, provider: provider.id });
});
