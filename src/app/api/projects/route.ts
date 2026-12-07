import { db } from "@/server/db";
import { route, ok, parseJson } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { projectSchema } from "@/server/validation";

export const GET = route(async () => {
  const user = await requireUser();
  const projects = await db.project.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { assets: true, flyers: true } }, assets: { take: 4, orderBy: { createdAt: "desc" }, select: { id: true, thumbKey: true } } },
  });
  return ok({
    projects: projects.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      assetCount: p._count.assets,
      flyerCount: p._count.flyers,
      previews: p.assets.map((a) => `/api/assets/${a.id}/file${a.thumbKey ? "?thumb=1" : ""}`),
    })),
  });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = await parseJson(req, projectSchema);
  const project = await db.project.create({ data: { userId: user.id, name: body.name, description: body.description ?? null } });
  return ok({ project }, { status: 201 });
});
