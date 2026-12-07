import { z } from "zod";
import { db } from "@/server/db";
import { route, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { resolveProvider } from "@/server/ai/registry";
import { runText } from "@/server/ai/run";
import { enforceRateLimit } from "@/server/rate-limit";

const schema = z.object({
  prompt: z.string().trim().min(3, "Escribe una idea primero").max(2000),
  target: z.enum(["image", "video"]).default("image"),
  styleId: z.string().max(50).nullish(),
  provider: z.string().max(30).optional(),
});

/** Mejora automática de prompts con un modelo de lenguaje. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await enforceRateLimit(`text:${user.id}`, 20, 60);
  const body = await parseJson(req, schema);
  const style = body.styleId ? await db.stylePreset.findFirst({ where: { id: body.styleId, isActive: true } }) : null;
  const provider = await resolveProvider("text", body.provider);
  const prompt = await runText(
    provider,
    (t) => t.enhancePrompt(body.prompt, { target: body.target, style: style ? `${style.name} (${style.promptSuffix})` : undefined }),
    user.id,
    "prompt.enhance",
  );
  return ok({ prompt, provider: provider.id });
});
