import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { route, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { flyerBodySchema as flyerBody } from "@/server/validation";


export const GET = route(async () => {
  const user = await requireUser();
  const flyers = await db.flyerDesign.findMany({ where: { userId: user.id }, orderBy: { updatedAt: "desc" } });
  return ok({ flyers });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseJson(req, flyerBody);
  let projectId = body.projectId ?? null;
  if (projectId && !(await db.project.findFirst({ where: { id: projectId, userId: user.id } }))) projectId = null;
  const flyer = await db.flyerDesign.create({
    data: { userId: user.id, name: body.name, templateId: body.templateId, data: body.data as Prisma.InputJsonValue, projectId },
  });
  return ok({ flyer }, { status: 201 });
});
