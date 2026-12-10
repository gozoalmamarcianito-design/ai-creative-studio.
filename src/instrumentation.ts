/** Se ejecuta una vez al arrancar el servidor Next.js. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.WORKER_MODE !== "external") {
    try {
      const { startWorker } = await import("./server/jobs/worker");
      startWorker();
    } catch (e) {
      console.error("No se pudo iniciar el procesador de trabajos", e);
    }
  }
}
