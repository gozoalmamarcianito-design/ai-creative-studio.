import { db } from "@/server/db";
import { route, ok } from "@/server/http";
import { requirePermission } from "@/server/auth/session";

export const GET = route(async () => {
  await requirePermission("admin.access");
  const since = new Date(Date.now() - 7 * 86400_000);
  const [users, byRole, assets, storage, jobs7d, jobsByProvider, recentFailures] = await Promise.all([
    db.user.count(),
    db.user.groupBy({ by: ["role"], _count: true }),
    db.asset.groupBy({ by: ["kind"], _count: true }),
    db.asset.aggregate({ _sum: { sizeBytes: true } }),
    db.job.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: true }),
    db.job.groupBy({ by: ["provider"], where: { createdAt: { gte: since } }, _count: true }),
    db.job.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
  ]);
  const days: { date: string; count: number }[] = await db.$queryRaw`
    SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS date, count(*)::int AS count
    FROM "Job" WHERE "createdAt" >= ${since} GROUP BY 1 ORDER BY 1`;
  return ok({
    users,
    byRole: Object.fromEntries(byRole.map((r) => [r.role, r._count])),
    images: assets.find((a) => a.kind === "IMAGE")?._count ?? 0,
    videos: assets.find((a) => a.kind === "VIDEO")?._count ?? 0,
    storageBytes: storage._sum.sizeBytes ?? 0,
    jobs7d: Object.fromEntries(jobs7d.map((j) => [j.status, j._count])),
    jobsByProvider: Object.fromEntries(jobsByProvider.map((j) => [j.provider, j._count])),
    failures7d: recentFailures,
    perDay: days,
  });
});
