import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/server/db";
import { route, ok } from "@/server/http";
import { requirePermission } from "@/server/auth/session";
import { usageToday } from "@/server/quota";

const q = z.object({ q: z.string().max(100).optional(), role: z.enum(["ADMIN", "EDITOR", "USER"]).optional() });

export const GET = route(async (req) => {
  await requirePermission("users.manage");
  const p = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  const where: Prisma.UserWhereInput = {};
  if (p.role) where.role = p.role;
  if (p.q) where.OR = [{ email: { contains: p.q, mode: "insensitive" } }, { name: { contains: p.q, mode: "insensitive" } }];
  const users = await db.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, email: true, name: true, role: true, status: true, dailyQuota: true, createdAt: true, lastLoginAt: true, _count: { select: { assets: true, jobs: true } } },
  });
  const withUsage = await Promise.all(users.map(async (u) => ({ ...u, usedToday: await usageToday(u.id) })));
  return ok({ users: withUsage });
});
