import { db } from "@/server/db";
import { route, ok, notFound, AppError } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { serializeJob } from "@/server/jobs/queue";
import { serializeAsset } from "@/server/assets";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const job = await db.job.findFirst({ where: { id: (await params).id, userId: user.id }, include: { assets: true } });
  if (!job) throw notFound("Trabajo no encontrado");
  // Si sigue en cola, cuántos trabajos (de cualquier usuario) van por delante.
  const queueAhead =
    job.status === "QUEUED"
      ? await db.job.count({ where: { OR: [{ status: "RUNNING" }, { status: "QUEUED", createdAt: { lt: job.createdAt } }] } })
      : null;
  return ok({ job: { ...serializeJob(job), queueAhead }, assets: job.assets.map(serializeAsset) });
});

/** Cancela un trabajo que aún no ha empezado. */
export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  const { id } = await params;
  const res = await db.job.updateMany({ where: { id, userId: user.id, status: "QUEUED" }, data: { status: "CANCELED", finishedAt: new Date() } });
  if (!res.count) throw new AppError(409, "NOT_CANCELABLE", "El trabajo ya está en proceso o terminado");
  return ok({ ok: true });
});
