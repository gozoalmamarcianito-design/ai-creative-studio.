import { db } from "@/server/db";
import { route, ok } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { dailyLimitFor, usageToday } from "@/server/quota";

export const GET = route(async () => {
  const user = await requireUser();
  const [used, limit, assets, projects, flyers, jobsByStatus] = await Promise.all([
    usageToday(user.id),
    dailyLimitFor(user),
    db.asset.groupBy({ by: ["kind"], where: { userId: user.id }, _count: true, _sum: { sizeBytes: true } }),
    db.project.count({ where: { userId: user.id } }),
    db.flyerDesign.count({ where: { userId: user.id } }),
    db.job.groupBy({ by: ["status"], where: { userId: user.id }, _count: true }),
  ]);
  return ok({
    usedToday: used,
    dailyLimit: limit,
    images: assets.find((a) => a.kind === "IMAGE")?._count ?? 0,
    videos: assets.find((a) => a.kind === "VIDEO")?._count ?? 0,
    storageBytes: assets.reduce((s, a) => s + (a._sum.sizeBytes ?? 0), 0),
    projects,
    flyers,
    jobs: Object.fromEntries(jobsByStatus.map((j) => [j.status, j._count])),
  });
});
