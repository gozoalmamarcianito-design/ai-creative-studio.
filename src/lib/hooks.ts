"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api-client";
import type { AssetDTO, JobDTO, ProjectDTO, ProviderDTO, StyleDTO } from "./types";

/** Carga simple de datos con estado de carga/error y recarga manual. */
export function useFetch<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    setLoading(true);
    api
      .get<T>(url)
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [url, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload, setData };
}

export const useProviders = () => useFetch<{ providers: ProviderDTO[]; defaults: Record<string, string | null> }>("/api/providers");
export const useStyles = () => useFetch<{ styles: StyleDTO[] }>("/api/styles");
export const useProjects = () => useFetch<{ projects: ProjectDTO[] }>("/api/projects");

/**
 * Sigue el estado de trabajos asíncronos consultando la API periódicamente
 * hasta que terminan. Devuelve los trabajos y los archivos resultantes.
 */
export function useJobTracker(onDone?: (job: JobDTO, assets: AssetDTO[]) => void) {
  const [jobs, setJobs] = useState<Record<string, JobDTO>>({});
  const [assets, setAssets] = useState<Record<string, AssetDTO[]>>({});
  const pending = useRef(new Set<string>());
  const cb = useRef(onDone);
  cb.current = onDone;

  const track = useCallback((job: JobDTO) => {
    setJobs((s) => ({ ...s, [job.id]: job }));
    if (job.status === "QUEUED" || job.status === "RUNNING") pending.current.add(job.id);
  }, []);

  useEffect(() => {
    const timer = setInterval(async () => {
      for (const id of [...pending.current]) {
        try {
          const r = await api.get<{ job: JobDTO; assets: AssetDTO[] }>(`/api/jobs/${id}`);
          setJobs((s) => ({ ...s, [id]: r.job }));
          if (!["QUEUED", "RUNNING"].includes(r.job.status)) {
            pending.current.delete(id);
            setAssets((s) => ({ ...s, [id]: r.assets }));
            cb.current?.(r.job, r.assets);
          }
        } catch {
          /* reintenta en el próximo ciclo */
        }
      }
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  return { jobs, assets, track, busy: Object.values(jobs).some((j) => j.status === "QUEUED" || j.status === "RUNNING") };
}
