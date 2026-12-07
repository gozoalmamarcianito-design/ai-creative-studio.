import { z } from "zod";
import { route, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { resolveProvider } from "@/server/ai/registry";
import { runText } from "@/server/ai/run";
import { enforceRateLimit } from "@/server/rate-limit";

const schema = z.object({
  brief: z.string().trim().min(5, "Describe tu flyer (mínimo 5 caracteres)").max(1000),
  tone: z.enum(["profesional", "divertido", "elegante", "urgente", "cercano"]).default("profesional"),
});

/** Redacción de textos del flyer con IA. */
export const POST = route(async (req) => {
  const user = await requireUser();
  await enforceRateLimit(`text:${user.id}`, 20, 60);
  const { brief, tone } = await parseJson(req, schema);
  const provider = await resolveProvider("text");
  const copy = await runText(provider, (t) => t.flyerCopy(brief, tone), user.id, "flyer.copy");
  return ok({ copy, provider: provider.id });
});
