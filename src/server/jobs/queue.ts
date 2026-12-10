import type { Job, JobType, Prisma } from "@prisma/client";
import { db } from "../db";

export interface EnqueueInput {
  userId: string;
  type: JobType;
  provider: string;
  model?: string | null;
  input: Record<string, unknown>;
  projectId?: string | null;
  maxAttempts?: number;
}

type Listener = () => void;
const listeners = new Set<Listener>();
/** Permite que el worker embebido reaccione al instante a un nuevo trabajo. */
export function onEnqueue(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export async function enqueueJob(i: EnqueueInput): Promise<Job> {
  let projectId = i.projectId ?? null;
  if (projectId) {
    const p = await db.project.findFirst({ where: { id: projectId, userId: i.userId }, select: { id: true } });
    if (!p) projectId = null;
  }
  const job = await db.job.create({
    data: {
      userId: i.userId,
      type: i.type,
      provider: i.provider,
      model: i.model ?? null,
      input: i.input as Prisma.InputJsonValue,
      projectId,
      maxAttempts: i.maxAttempts ?? 3,
    },
  });
  listeners.forEach((l) => l());
  // Garantiza que el procesador embebido esté funcionando en este mismo proceso, aunque
  // instrumentation.ts no lo haya arrancado (p. ej. por una diferencia de plataforma).
  if (process.env.WORKER_MODE !== "external") {
    void import("./worker").then((m) => m.startWorker()).catch((e) => console.error("No se pudo iniciar el procesador de trabajos", e));
  }
  return job;
}

/** Toma de forma atómica el siguiente trabajo pendiente (seguro con varios workers). */
export async function claimNextJob(): Promise<Job | null> {
  // Las columnas son "timestamp sin zona" en UTC (así las guarda Prisma): se compara con la
  // hora UTC, no con now() a secas, que usa la zona horaria del servidor PostgreSQL
  // (en Windows suele ser la hora local, p. ej. UTC-3, y el trabajo nunca empezaba).
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "Job" SET "status" = 'RUNNING', "startedAt" = (now() AT TIME ZONE 'UTC'), "attempts" = "attempts" + 1, "updatedAt" = (now() AT TIME ZONE 'UTC')
    WHERE "id" = (
      SELECT "id" FROM "Job"
      WHERE "status" = 'QUEUED' AND "runAfter" <= (now() AT TIME ZONE 'UTC')
      ORDER BY "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING "id"`;
  if (!rows.length) return null;
  return db.job.findUnique({ where: { id: rows[0].id } });
}

/** Re-encola trabajos que quedaron "RUNNING" por un reinicio del servidor. */
export async function recoverStuckJobs(olderThanMinutes = 30) {
  const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
  const stuck = await db.job.findMany({ where: { status: "RUNNING", startedAt: { lt: cutoff } } });
  for (const j of stuck) {
    await db.job.update({
      where: { id: j.id },
      data:
        j.attempts < j.maxAttempts
          ? { status: "QUEUED", runAfter: new Date() }
          : { status: "FAILED", error: "El trabajo se interrumpió", errorCode: "INTERRUPTED", finishedAt: new Date() },
    });
  }
  return stuck.length;
}

export function serializeJob(j: Job & { assets?: { id: string }[] }) {
  const output = (j.output ?? {}) as { assetIds?: string[]; progress?: string };
  return {
    id: j.id,
    type: j.type,
    status: j.status,
    provider: j.provider,
    model: j.model,
    input: j.input,
    error: j.error,
    errorCode: j.errorCode,
    attempts: j.attempts,
    progress: output.progress ?? null,
    assetIds: output.assetIds ?? j.assets?.map((a) => a.id) ?? [],
    createdAt: j.createdAt.toISOString(),
    startedAt: j.startedAt?.toISOString() ?? null,
    finishedAt: j.finishedAt?.toISOString() ?? null,
  };
}
export type JobDTO = ReturnType<typeof serializeJob>;
