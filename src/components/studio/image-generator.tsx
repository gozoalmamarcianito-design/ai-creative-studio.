"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ImagePlus, Sparkles, Wand2, Settings2, Heart, Pencil } from "lucide-react";
import { Button, Card, Field, Input, Select, Textarea, cn, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage } from "@/lib/api-client";
import { useJobTracker, useProjects, useProviders, useStyles } from "@/lib/hooks";
import { ASPECT_LABELS, ASPECT_RATIOS, type AspectRatio } from "@/lib/constants";
import type { AssetDTO, JobDTO } from "@/lib/types";
import { DownloadMenu, JobRow, MissingProviderNotice, ProviderSelect } from "./shared";

export function StylePicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { data } = useStyles();
  const styles = data?.styles ?? [];
  return (
    <div className="flex flex-wrap gap-2" data-testid="style-picker">
      <button
        type="button"
        onClick={() => onChange(null)}
        className={cn("rounded-full border px-3 py-1 text-xs transition", !value ? "border-violet-500 bg-violet-600/20 text-white" : "border-border text-zinc-400 hover:text-white")}
      >
        Sin estilo
      </button>
      {styles.map((s) => (
        <button
          key={s.id}
          type="button"
          title={s.description}
          onClick={() => onChange(s.id)}
          className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition", value === s.id ? "border-violet-500 bg-violet-600/20 text-white" : "border-border text-zinc-400 hover:text-white")}
        >
          <span className="h-2 w-2 rounded-full" style={{ background: s.accentColor }} />
          {s.name}
        </button>
      ))}
    </div>
  );
}

export function ImageGenerator({ isAdmin, initialStyle }: { isAdmin: boolean; initialStyle?: string | null }) {
  const toast = useToast();
  const providers = useProviders();
  const projects = useProjects();
  const [prompt, setPrompt] = useState("");
  const [negative, setNegative] = useState("");
  const [styleId, setStyleId] = useState<string | null>(initialStyle ?? null);
  const [aspect, setAspect] = useState<AspectRatio>("1:1");
  const [count, setCount] = useState(1);
  const [quality, setQuality] = useState<"low" | "medium" | "high">("medium");
  const [seed, setSeed] = useState("");
  const [provider, setProvider] = useState("");
  const [projectId, setProjectId] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<AssetDTO[]>([]);
  const [history, setHistory] = useState<JobDTO[]>([]);

  const tracker = useJobTracker((job, assets) => {
    if (job.status === "SUCCEEDED") {
      setResults((r) => [...assets, ...r]);
      toast(`¡${assets.length > 1 ? `${assets.length} imágenes generadas` : "Imagen generada"}!`, "success");
    } else if (job.status === "FAILED") toast(job.error ?? "La generación falló", "error");
  });

  useEffect(() => {
    api.get<{ jobs: JobDTO[] }>("/api/jobs?type=IMAGE_GENERATE&limit=8").then((r) => {
      setHistory(r.jobs);
      r.jobs.filter((j) => j.status === "QUEUED" || j.status === "RUNNING").forEach(tracker.track);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = providers.data?.providers ?? [];
  const hasText = list.some((p) => p.available && p.capabilities.includes("text"));
  const jobs = useMemo(() => {
    const merged = new Map(history.map((j) => [j.id, j]));
    Object.values(tracker.jobs).forEach((j) => merged.set(j.id, j));
    return [...merged.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  }, [history, tracker.jobs]);

  async function enhance() {
    setEnhancing(true);
    try {
      const r = await api.post<{ prompt: string }>("/api/ai/enhance-prompt", { prompt, target: "image", styleId });
      setPrompt(r.prompt);
      toast("Prompt mejorado con IA", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setEnhancing(false);
    }
  }

  async function generate() {
    setSubmitting(true);
    try {
      const r = await api.post<{ job: JobDTO }>("/api/generate/image", {
        prompt,
        negativePrompt: negative || undefined,
        styleId,
        aspectRatio: aspect,
        count,
        quality,
        seed: seed ? Number(seed) : undefined,
        provider: provider || undefined,
        projectId: projectId || null,
      });
      tracker.track(r.job);
      toast("Generación en curso…", "info");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleFav(a: AssetDTO) {
    const r = await api.patch<{ asset: AssetDTO }>(`/api/assets/${a.id}`, { favorite: !a.favorite });
    setResults((s) => s.map((x) => (x.id === a.id ? r.asset : x)));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
      <Card className="h-fit space-y-5">
        {providers.data && <MissingProviderNotice providers={list} capability="imageGenerate" isAdmin={isAdmin} />}
        <Field label="Describe tu imagen" htmlFor="prompt" hint={`${prompt.length}/4000`}>
          <Textarea
            id="prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={4000}
            rows={5}
            placeholder="Ej.: Un faro en un acantilado al atardecer, olas rompiendo, cielo dorado"
          />
        </Field>
        <Button variant="secondary" size="sm" icon={<Wand2 className="h-4 w-4" />} onClick={enhance} loading={enhancing} disabled={prompt.trim().length < 3 || !hasText} title={hasText ? "Reescribe el prompt con IA" : "Requiere un proveedor de texto (Anthropic u OpenAI)"}>
          Mejorar prompt con IA
        </Button>

        <div>
          <p className="mb-2 text-sm font-medium text-zinc-300">Estilo artístico</p>
          <StylePicker value={styleId} onChange={setStyleId} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Formato" htmlFor="aspect">
            <Select id="aspect" value={aspect} onChange={(e) => setAspect(e.target.value as AspectRatio)}>
              {ASPECT_RATIOS.map((a) => (
                <option key={a} value={a}>
                  {ASPECT_LABELS[a]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cantidad" htmlFor="count">
            <Select id="count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "imagen" : "imágenes"}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <button type="button" onClick={() => setAdvanced((a) => !a)} className="flex items-center gap-2 text-sm text-zinc-400 hover:text-white">
          <Settings2 className="h-4 w-4" /> {advanced ? "Ocultar" : "Mostrar"} opciones avanzadas
        </button>
        {advanced && (
          <div className="space-y-4 rounded-xl border border-border p-4">
            <Field label="Evitar (prompt negativo)" htmlFor="neg">
              <Input id="neg" value={negative} onChange={(e) => setNegative(e.target.value)} maxLength={1000} placeholder="borroso, texto, marcas de agua" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Calidad" htmlFor="quality">
                <Select id="quality" value={quality} onChange={(e) => setQuality(e.target.value as typeof quality)}>
                  <option value="low">Rápida</option>
                  <option value="medium">Equilibrada</option>
                  <option value="high">Máxima</option>
                </Select>
              </Field>
              <Field label="Semilla" htmlFor="seed" hint="opcional">
                <Input id="seed" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="Aleatoria" />
              </Field>
            </div>
            <Field label="Proveedor" htmlFor="provider">
              <ProviderSelect providers={list} capability="imageGenerate" value={provider} onChange={setProvider} />
            </Field>
            <Field label="Guardar en proyecto" htmlFor="project">
              <Select id="project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">Sin proyecto</option>
                {projects.data?.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}

        <Button size="lg" className="w-full" icon={<Sparkles className="h-5 w-5" />} onClick={generate} loading={submitting} disabled={prompt.trim().length < 3}>
          Generar
        </Button>
      </Card>

      <div className="space-y-6">
        <div>
          <h2 className="mb-3 font-semibold">Resultados</h2>
          {tracker.busy && (
            <div className="mb-4 flex items-center gap-3 rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 text-sm text-violet-100" data-testid="generating">
              <Spinner /> Generando… las imágenes aparecerán aquí automáticamente.
            </div>
          )}
          {results.length === 0 && !tracker.busy ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-20 text-center text-sm text-muted">
              <ImagePlus className="mb-3 h-10 w-10" />
              Escribe un prompt y pulsa «Generar».
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2" data-testid="results">
              {results.map((a) => (
                <div key={a.id} className="overflow-hidden rounded-2xl border border-border bg-surface">
                  <a href={a.url} target="_blank" rel="noreferrer" className="checker block">
                    <img src={a.url} alt={a.prompt ?? ""} className="w-full object-contain" />
                  </a>
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => toggleFav(a)} aria-label="Favorito">
                        <Heart className={cn("h-4 w-4", a.favorite && "fill-fuchsia-500 text-fuchsia-500")} />
                      </Button>
                      <Link href={`/studio/editor?asset=${a.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-zinc-300 hover:bg-surface-2">
                        <Pencil className="h-4 w-4" /> Editar
                      </Link>
                    </div>
                    <DownloadMenu asset={a} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {jobs.length > 0 && (
          <div>
            <h2 className="mb-3 font-semibold">Actividad reciente</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {jobs.map((j) => (
                <JobRow key={j.id} job={j} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
