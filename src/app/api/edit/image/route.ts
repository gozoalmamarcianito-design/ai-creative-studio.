import { z } from "zod";
import { route, ok, badRequest } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { resolveProvider } from "@/server/ai/registry";
import { enqueueJob, serializeJob } from "@/server/jobs/queue";
import { imageEditInput } from "@/server/jobs/schemas";
import { assertCanGenerate } from "@/server/quota";
import { getOwnedAsset } from "@/server/assets";
import { readFormFile, sanitizeImage } from "@/server/files/validate";
import { storage } from "@/server/storage";
import { randomToken } from "@/server/crypto";
import { EDIT_LABELS } from "@/lib/constants";

/** Edición con IA. Multipart: assetId, operation, prompt, searchPrompt, strength, provider, mask (PNG). */
export const POST = route(async (req) => {
  const user = await requireUser();
  const form = await req.formData().catch(() => {
    throw badRequest("Se esperaba multipart/form-data");
  });
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const input = imageEditInput.parse({
    assetId: str("assetId"),
    operation: str("operation"),
    prompt: str("prompt"),
    searchPrompt: str("searchPrompt"),
    strength: str("strength") ? Number(str("strength")) : undefined,
  });
  const meta = EDIT_LABELS[input.operation];
  if (meta.needsPrompt && !input.prompt) throw badRequest("Esta operación necesita una descripción (prompt)");
  if (input.operation === "searchReplace" && !input.searchPrompt) throw badRequest("Indica qué objeto buscar");
  const asset = await getOwnedAsset(user.id, input.assetId);
  if (asset.kind !== "IMAGE") throw badRequest("Sólo se pueden editar imágenes");

  const provider = await resolveProvider("imageEdit", z.string().max(30).optional().parse(str("provider")), input.operation);
  await assertCanGenerate(user, 1, provider.id !== "local");

  let maskKey: string | undefined;
  if (meta.needsMask) {
    const maskBuf = await readFormFile(form, "mask", 20 * 1024 * 1024);
    if (!maskBuf) throw badRequest("Pinta la zona a modificar (falta la máscara)");
    const mask = await sanitizeImage(maskBuf, 20 * 1024 * 1024);
    maskKey = `tmp/masks/${user.id}/${Date.now()}-${randomToken(8)}.png`;
    await storage().put(maskKey, mask.data, mask.mime);
  }
  const job = await enqueueJob({
    userId: user.id,
    type: "IMAGE_EDIT",
    provider: provider.id,
    model: provider.model?.("imageEdit"),
    projectId: asset.projectId,
    input: { ...input, maskKey },
  });
  return ok({ job: serializeJob(job) }, { status: 202 });
});
