import type { Job, Prisma } from "@prisma/client";
import { db } from "../db";
import { env } from "../env";
import { logger } from "../logger";
import { storage } from "../storage";
import { AIError, userMessage } from "../ai/errors";
import { claimNextJob, onEnqueue, recoverStuckJobs } from "./queue";
import { handleImageEdit, handleImageGenerate } from "./handlers/image";
import { handleSlideshow, handleVideoGenerate } from "./handlers/video";
import { cleanupRateLimits } from "../rate-limit";

type Progress = (msg: string) => void;
const HANDLERS: Record<Job["type"], (job: Job, progress: Progress) => Promise<string[]>> = {
  IMAGE_GENERATE: handleImageGenerate,
  IMAGE_EDIT: (j) => handleImageEdit(j),
  VIDEO_GENERATE: handleVideoGenerate,
  VIDEO_SLIDESHOW: handleSlideshow,
};

/** Espera exponencial con jitter: 5s, 10s, 20s… (máx. 2 min). */
export function backoffMs(attempt: number): number {
  const base = Math.min(5000 * 2 ** (attempt - 1), 120_000);
  return base + Math.floor(Math.random() * 1000);
}

async function cleanupInputs(job: Job) {
  const maskKey = (job.input as { maskKey?: string })?.maskKey;
  if (maskKey) await storage().delete(maskKey).catch(() => {});
}

export async function processJob(job: Job): Promise<void> {
  const started = Date.now();
  let lastProgress = 0;
  const progress: Progress = (msg) => {
    if (Date.now() - lastProgress < 1500) return;
    lastProgress = Date.now();
    db.job.update({ where: { id: job.id }, data: { output: { progress: msg } } }).catch(() => {});
  };
  try {
    const assetIds = await HANDLERS[job.type](job, progress);
    await db.job.update({
      where: { id: job.id },
      data: { status: "SUCCEEDED", output: { assetIds } as Prisma.InputJsonValue, finishedAt: new Date(), error: null, errorCode: null },
    });
    await cleanupInputs(job);
    logger.info("Trabajo completado", { jobId: job.id, type: job.type, provider: job.provider, ms: Date.now() - started });
  } catch (e) {
    const aiErr = e instanceof AIError ? e : null;
    const retryable = aiErr?.retryable ?? false;
    const canRetry = retryable && job.attempts < job.maxAttempts;
    const message = aiErr ? userMessage(aiErr) : "Error interno al procesar el trabajo";
    logger.warn("Trabajo fallido", { jobId: job.id, type: job.type, provider: job.provider, attempt: job.attempts, retry: canRetry, code: aiErr?.code, err: e });
    await db.job.update({
      where: { id: job.id },
      data: canRetry
        ? { status: "QUEUED", runAfter: new Date(Date.now() + backoffMs(job.attempts)), error: message, errorCode: aiErr?.code ?? "INTERNAL", output: { progress: "Reintentando…" } }
        : { status: "FAILED", error: message, errorCode: aiErr?.code ?? "INTERNAL", finishedAt: new Date() },
    });
    if (!canRetry) await cleanupInputs(job);
  }
}

/** Tiempo máximo de un trabajo antes de darlo por colgado. */
export function jobTimeoutMs(job: Pick<Job, "type">): number {
  return job.type === "VIDEO_GENERATE" || job.type === "VIDEO_SLIDESHOW" ? 40 * 60_000 : 20 * 60_000;
}

let started = false;
let active = 0;
let wake: (() => void) | null = null;

/** Inicia el bucle del worker (idempotente). */
export function startWorker() {
  if (started) return;
  started = true;
  const concurrency = env().WORKER_CONCURRENCY;
  onEnqueue(() => wake?.());
  logger.info("Worker de trabajos iniciado", { concurrency });

  recoverStuckJobs().catch((e) => logger.error("Error recuperando trabajos", { err: e }));
  setInterval(() => {
    recoverStuckJobs().catch(() => {});
    cleanupRateLimits().catch(() => {});
  }, 10 * 60_000).unref();

  const loop = async () => {
    for (;;) {
      try {
        while (active < concurrency) {
          const job = await claimNextJob();
          if (!job) break;
          active++;
          // Vigilante: si un trabajo se cuelga, se marca como fallido y libera su lugar
          // para que los demás trabajos no queden esperando para siempre.
          let timer: NodeJS.Timeout | undefined;
          const watchdog = new Promise<void>((resolve) => {
            timer = setTimeout(async () => {
              logger.error("Trabajo colgado: se cancela", { jobId: job.id, type: job.type, provider: job.provider });
              await db.job
                .updateMany({
                  where: { id: job.id, status: "RUNNING" },
                  data: { status: "FAILED", error: "El trabajo tardó demasiado y se canceló. Vuelve a intentarlo.", errorCode: "TIMEOUT", finishedAt: new Date() },
                })
                .catch(() => {});
              resolve();
            }, jobTimeoutMs(job));
          });
          Promise.race([processJob(job), watchdog]).finally(() => {
            clearTimeout(timer);
            active--;
            wake?.();
          });
        }
      } catch (e) {
        logger.error("Error en el bucle del worker", { err: e });
      }
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 2000);
        wake = () => {
          clearTimeout(t);
          wake = null;
          resolve();
        };
      });
    }
  };
  void loop();
}
