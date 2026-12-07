/** Se ejecuta una vez al arrancar el servidor Next.js. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.WORKER_MODE !== "external") {
    const { startWorker } = await import("./server/jobs/worker");
    startWorker();
  }
}
