/**
 * Worker independiente para producción con WORKER_MODE=external:
 *   npx tsx scripts/worker.ts
 * Puede ejecutarse en varias réplicas: la cola usa FOR UPDATE SKIP LOCKED.
 */
import { startWorker } from "../src/server/jobs/worker";

startWorker();
process.on("SIGTERM", () => process.exit(0));
