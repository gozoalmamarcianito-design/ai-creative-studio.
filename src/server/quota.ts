import { db } from "./db";
import { getSettings } from "./settings";
import { AppError } from "./http";
import { enforceRateLimit } from "./rate-limit";
import type { SessionUser } from "./auth/session";

export async function dailyLimitFor(user: Pick<SessionUser, "role" | "dailyQuota">): Promise<number> {
  if (user.dailyQuota !== null && user.dailyQuota !== undefined) return user.dailyQuota;
  const s = await getSettings();
  return user.role === "ADMIN" ? s.quotaAdmin : user.role === "EDITOR" ? s.quotaEditor : s.quotaUser;
}

export async function usageToday(userId: string): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return db.job.count({ where: { userId, createdAt: { gte: start }, status: { not: "FAILED" }, provider: { not: "local" } } });
}

/** Aplica límite por minuto y cuota diaria antes de crear un trabajo de IA. */
export async function assertCanGenerate(user: SessionUser, cost = 1, countsTowardQuota = true) {
  const s = await getSettings();
  await enforceRateLimit(`gen:${user.id}`, s.generationsPerMinute, 60, "Has alcanzado el límite de generaciones por minuto.");
  if (!countsTowardQuota) return;
  const limit = await dailyLimitFor(user);
  if (limit === 0) return;
  const used = await usageToday(user.id);
  if (used + cost > limit) {
    throw new AppError(429, "QUOTA_EXCEEDED", `Has alcanzado tu cuota diaria (${limit} generaciones). Se renueva a medianoche UTC.`);
  }
}
