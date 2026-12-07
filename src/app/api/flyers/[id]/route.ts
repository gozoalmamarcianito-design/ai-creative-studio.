import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { route, ok, parseJson, notFound } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { flyerBodySchema as flyerBody } from "@/server/validation";

type Ctx = { params: Promise<{ id: string }> };

async function owned(userId: string, id: string) {
  const f = await db.flyerDesign.findFirst({ where: { id, userId } });
  if (!f) throw notFound("Flyer no encontrado");
  return f;
}

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  return ok({ flyer: await owned(user.id, (await params).id) });
});

export const PUT = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  const f = await owned(user.id, (await params).id);
  const body = await parseJson(req, flyerBody);
  let projectId = body.projectId ?? null;
  if (projectId && !(await db.project.findFirst({ where: { id: projectId, userId: user.id } }))) projectId = null;
  const flyer = await db.flyerDesign.update({
    where: { id: f.id },
    data: { name: body.name, templateId: body.templateId, data: body.data as Prisma.InputJsonValue, projectId },
  });
  return ok({ flyer });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const f = await owned(user.id, (await params).id);
  await db.flyerDesign.delete({ where: { id: f.id } });
  return ok({ ok: true });
});
