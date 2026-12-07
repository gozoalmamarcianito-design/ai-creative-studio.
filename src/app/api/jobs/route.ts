import { z } from "zod";
import { db } from "@/server/db";
import { route, ok } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { serializeJob } from "@/server/jobs/queue";

const q = z.object({
  type: z.enum(["IMAGE_GENERATE", "IMAGE_EDIT", "VIDEO_GENERATE", "VIDEO_SLIDESHOW"]).optional(),
  active: z.enum(["1"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const GET = route(async (req) => {
  const user = await requireUser();
  const p = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  const jobs = await db.job.findMany({
    where: { userId: user.id, ...(p.type ? { type: p.type } : {}), ...(p.active ? { status: { in: ["QUEUED", "RUNNING"] } } : {}) },
    orderBy: { createdAt: "desc" },
    take: p.limit,
  });
  return ok({ jobs: jobs.map(serializeJob) });
});
