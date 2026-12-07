import { db } from "@/server/db";
import { route, ok, parseJson, AppError } from "@/server/http";
import { requireUser, requirePermission } from "@/server/auth/session";
import { styleSchema } from "@/server/validation";
import { can } from "@/lib/roles";
import { audit } from "@/server/audit";

export const GET = route(async (req) => {
  const user = await requireUser();
  const all = new URL(req.url).searchParams.get("all") === "1" && can(user.role, "styles.manage");
  const styles = await db.stylePreset.findMany({ where: all ? {} : { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  return ok({ styles });
});

export const POST = route(async (req) => {
  const user = await requirePermission("styles.manage");
  const body = await parseJson(req, styleSchema);
  if (await db.stylePreset.findUnique({ where: { slug: body.slug } })) throw new AppError(409, "SLUG_TAKEN", "Ya existe un estilo con ese identificador");
  const style = await db.stylePreset.create({ data: { ...body, negativePrompt: body.negativePrompt ?? null, createdById: user.id } });
  await audit("style.create", { userId: user.id, target: style.id });
  return ok({ style }, { status: 201 });
});
