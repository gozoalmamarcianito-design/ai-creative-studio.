import { z } from "zod";
import { db } from "@/server/db";
import { route, ok } from "@/server/http";
import { requirePermission } from "@/server/auth/session";
import { serializeJob } from "@/server/jobs/queue";

const q = z.object({
  type: z.enum(["audit", "jobs"]).default("audit"),
  status: z.enum(["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELED"]).optional(),
  action: z.string().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const GET = route(async (req) => {
  await requirePermission("logs.view");
  const p = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  if (p.type === "jobs") {
    const jobs = await db.job.findMany({
      where: p.status ? { status: p.status } : {},
      orderBy: { createdAt: "desc" },
      take: p.limit,
      include: { user: { select: { email: true, name: true } } },
    });
    return ok({ jobs: jobs.map((j) => ({ ...serializeJob(j), user: j.user })) });
  }
  const logs = await db.auditLog.findMany({
    where: p.action ? { action: { startsWith: p.action } } : {},
    orderBy: { createdAt: "desc" },
    take: p.limit,
    include: { user: { select: { email: true, name: true } } },
  });
  return ok({ logs });
});
