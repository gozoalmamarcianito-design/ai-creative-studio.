"use client";

import { useEffect, useMemo, useState } from "react";
import { Clapperboard, Film, Images, Wand2, X, ArrowLeft, ArrowRight, Presentation } from "lucide-react";
import { Button, Card, EmptyState, Field, Input, Select, Tabs, Textarea, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage } from "@/lib/api-client";
import { useJobTracker, useProviders } from "@/lib/hooks";
import { TRANSITIONS, type Transition } from "@/lib/constants";
import type { AssetDTO, JobDTO } from "@/lib/types";
import { AssetPicker, DownloadMenu, JobRow, MissingProviderNotice, ProviderSelect } from "./shared";
import { StylePicker } from "./style-picker";
import { ReferencePicker } from "./reference-picker";

type Mode = "text" | "image" | "slideshow";
const TRANSITION_LABELS: Record<Transition, string> = {
  fade: "Fundido",
  slideleft: "Deslizar izquierda",
  slideright: "Deslizar derecha",
  circleopen: "Círculo",
  dissolve: "Disolver",
  wipeleft: "Barrido",
  smoothup: "Suave hacia arriba",
  none: "Corte directo",
};

export function VideoStudio({ isAdmin }: { isAdmin: boolean }) {
  const toast = useToast();
  const providers = useProviders();
  const [mode, setMode] = useState<Mode>("slideshow");
  const [videos, setVideos] = useState<AssetDTO[]>([]);
  const [history, setHistory] = useState<JobDTO[]>([]);
  const [submitting, setSubmitting] = useState(false);
  // IA
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [duration, setDuration] = useState(5);
  const [provider, setProvider] = useState("");
  const [styleId, setStyleId] = useState<string | null>(null);
  const [refs, setRefs] = useState<AssetDTO[]>([]);
  const [refImage, setRefImage] = useState<AssetDTO | null>(null);
  const [enhancing, setEnhancing] = useState(false);
  // Presentación
  const [slides, setSlides] = useState<AssetDTO[]>([]);
  const [seconds, setSeconds] = useState(3);
  const [transition, setTransition] = useState<Transition>("fade");
  const [kenBurns, setKenBurns] = useState(true);
  const [title, setTitle] = useState("");
  const [picker, setPicker] = useState<"ref" | "slides" | null>(null);

  const tracker = useJobTracker((job, assets) => {
    if (job.status === "SUCCEEDED") {
      setVideos((v) => [...assets, ...v]);
      toast("¡Video listo!", "success");
    } else if (job.status === "FAILED") toast(job.error ?? "No se pudo crear el video", "error");
  });

  useEffect(() => {
    api.get<{ items: AssetDTO[] }>("/api/assets?kind=VIDEO&limit=24").then((r) => setVideos(r.items));
    Promise.all([api.get<{ jobs: JobDTO[] }>("/api/jobs?type=VIDEO_GENERATE&limit=6"), api.get<{ jobs: JobDTO[] }>("/api/jobs?type=VIDEO_SLIDESHOW&limit=6")]).then(([a, b]) => {
      const all = [...a.jobs, ...b.jobs];
      setHistory(all);
      all.filter((j) => j.status === "QUEUED" || j.status === "RUNNING").forEach(tracker.track);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const jobs = useMemo(() => {
    const m = new Map(history.map((j) => [j.id, j]));
    Object.values(tracker.jobs).forEach((j) => m.set(j.id, j));
    return [...m.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  }, [history, tracker.jobs]);

  const list = providers.data?.providers ?? [];
  const hasText = list.some((p) => p.available && p.capabilities.includes("text"));
  const hasVideo = list.some((p) => p.available && p.capabilities.includes("video"));

  async function submit() {
    setSubmitting(true);
    try {
      const r =
        mode === "slideshow"
          ? await api.post<{ job: JobDTO }>("/api/videos/slideshow", {
              assetIds: slides.map((s) => s.id),
              secondsPerImage: seconds,
              transition,
              kenBurns,
              aspectRatio: aspect,
              title: title || undefined,
            })
          : await api.post<{ job: JobDTO }>("/api/videos/generate", {
              prompt,
              assetId: mode === "image" ? refImage?.id : null,
              aspectRatio: aspect,
              durationSec: duration,
              provider: provider || undefined,
              styleId: mode === "text" ? styleId : null,
              referenceAssetIds: mode === "text" && refs.length ? refs.map((r) => r.id) : undefined,
            });
      tracker.track(r.job);
      toast(mode === "slideshow" ? "Renderizando presentación…" : "Generando video con IA (puede tardar varios minutos)…", "info");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function enhance() {
    setEnhancing(true);
    try {
      const r = await api.post<{ prompt: string }>("/api/ai/enhance-prompt", { prompt, target: "video" });
      setPrompt(r.prompt);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setEnhancing(false);
    }
  }

  const move = (i: number, d: -1 | 1) =>
    setSlides((s) => {
      const n = [...s];
      const j = i + d;
      if (j < 0 || j >= n.length) return s;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const canSubmit = mode === "slideshow" ? slides.length > 0 : prompt.trim().length >= 3 && (mode === "text" || !!refImage) && hasVideo;
  const estimated = slides.length ? Math.max(seconds, slides.length * seconds - (transition !== "none" ? (slides.length - 1) * Math.min(0.8, seconds / 2) : 0)) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_1fr]">
      <div className="space-y-4">
        <Tabs<Mode>
          value={mode}
          onChange={setMode}
          items={[
            { value: "slideshow", label: "Presentación", icon: <Presentation className="h-4 w-4" /> },
            { value: "text", label: "Texto → video", icon: <Clapperboard className="h-4 w-4" /> },
            { value: "image", label: "Imagen → video", icon: <Images className="h-4 w-4" /> },
          ]}
        />
        <Card className="space-y-4">
          {mode !== "slideshow" && providers.data && <MissingProviderNotice providers={list} capability="video" isAdmin={isAdmin} />}

          {mode === "slideshow" ? (
            <>
              <p className="text-sm text-muted">Crea un video MP4 animado a partir de tus imágenes, con transiciones y efecto Ken Burns. Se renderiza en el servidor y no consume cuota de IA.</p>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{slides.length} imágenes</p>
                <Button size="sm" variant="secondary" icon={<Images className="h-4 w-4" />} onClick={() => setPicker("slides")}>
                  Añadir imágenes
                </Button>
              </div>
              {slides.length > 0 && (
                <div className="grid grid-cols-4 gap-2" data-testid="slides">
                  {slides.map((s, i) => (
                    <div key={`${s.id}-${i}`} className="group relative aspect-square overflow-hidden rounded-lg border border-border">
                      <img src={s.thumbUrl} alt="" className="h-full w-full object-cover" />
                      <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-xs">{i + 1}</span>
                      <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/70 opacity-0 transition group-hover:opacity-100">
                        <button onClick={() => move(i, -1)} aria-label="Mover antes" className="p-1">
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => setSlides((x) => x.filter((_, k) => k !== i))} aria-label="Quitar" className="p-1">
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => move(i, 1)} aria-label="Mover después" className="p-1">
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Segundos por imagen" htmlFor="secs">
                  <Input id="secs" type="number" min={1} max={15} step={0.5} value={seconds} onChange={(e) => setSeconds(Math.min(15, Math.max(1, Number(e.target.value) || 1)))} />
                </Field>
                <Field label="Transición" htmlFor="trans">
                  <Select id="trans" value={transition} onChange={(e) => setTransition(e.target.value as Transition)}>
                    {TRANSITIONS.map((t) => (
                      <option key={t} value={t}>
                        {TRANSITION_LABELS[t]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Título inicial (opcional)" htmlFor="vtitle">
                <Input id="vtitle" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Nuestro verano 2026" />
              </Field>
              <Toggle label="Efecto Ken Burns (zoom suave)" checked={kenBurns} onChange={setKenBurns} />
            </>
          ) : (
            <>
              {mode === "image" && (
                <div>
                  <p className="mb-2 text-sm font-medium">Imagen inicial</p>
                  {refImage ? (
                    <div className="flex items-center gap-3">
                      <img src={refImage.thumbUrl} alt="" className="h-20 w-20 rounded-lg object-cover" />
                      <Button size="sm" variant="ghost" onClick={() => setPicker("ref")}>
                        Cambiar
                      </Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="secondary" icon={<Images className="h-4 w-4" />} onClick={() => setPicker("ref")}>
                      Elegir imagen
                    </Button>
                  )}
                </div>
              )}
              <Field label={mode === "image" ? "Describe el movimiento" : "Describe la escena"} htmlFor="vprompt">
                <Textarea id="vprompt" rows={4} value={prompt} maxLength={2000} onChange={(e) => setPrompt(e.target.value)} placeholder="Un dron sobrevuela un valle con niebla al amanecer, cámara avanzando lentamente" />
              </Field>
              {mode === "text" && <StylePicker id="video-style" value={styleId} onChange={setStyleId} />}
              {mode === "text" && <ReferencePicker value={refs} onChange={setRefs} hasVision={hasText} />}
              <Button size="sm" variant="secondary" icon={<Wand2 className="h-4 w-4" />} onClick={enhance} loading={enhancing} disabled={prompt.trim().length < 3 || !hasText}>
                Mejorar prompt con IA
              </Button>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Duración" htmlFor="dur">
                  <Select id="dur" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                    <option value={5}>5 segundos</option>
                    <option value={9}>9 segundos</option>
                    <option value={15}>15 segundos (por escenas)</option>
                    <option value={20}>20 segundos (por escenas)</option>
                    <option value={30}>30 segundos (por escenas)</option>
                  </Select>
                </Field>
                <Field label="Proveedor" htmlFor="vprov">
                  <ProviderSelect providers={list} capability="video" value={provider} onChange={setProvider} />
                </Field>
              </div>
              <p className="text-xs text-muted">Un video con IA consume 5 generaciones de tu cuota diaria. «Video por escenas (gratis)» crea varias imágenes con tu proveedor de imágenes y las anima con zoom y transiciones; las duraciones de 15 a 30 s son para ese modo.</p>
            </>
          )}
          <Field label="Formato" htmlFor="vaspect">
            <Select id="vaspect" value={aspect} onChange={(e) => setAspect(e.target.value as typeof aspect)}>
              <option value="16:9">Horizontal 16:9</option>
              <option value="9:16">Vertical 9:16 (Reels, TikTok)</option>
              <option value="1:1">Cuadrado 1:1</option>
            </Select>
          </Field>
          <Button size="lg" className="w-full" icon={<Film className="h-5 w-5" />} onClick={submit} loading={submitting} disabled={!canSubmit}>
            {mode === "slideshow" ? `Crear video${estimated ? ` (~${estimated.toFixed(1)} s)` : ""}` : "Generar video con IA"}
          </Button>
        </Card>
        {jobs.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">Trabajos recientes</h2>
            {jobs.map((j) => (
              <JobRow key={j.id} job={j} />
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-3 font-semibold">Mis videos</h2>
        {videos.length === 0 ? (
          <EmptyState icon={<Film className="h-8 w-8" />} title="Todavía no hay videos" description="Crea una presentación con tus imágenes o genera un video con IA." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2" data-testid="videos">
            {videos.map((v) => (
              <Card key={v.id} className="p-3">
                <video src={v.url} poster={v.thumbUrl} controls preload="none" className="w-full rounded-lg bg-black" />
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{v.title ?? "Video"}</p>
                    <p className="text-xs text-muted">
                      {v.width}×{v.height} · {v.durationSec?.toFixed(1)} s · {v.provider}
                    </p>
                  </div>
                  <DownloadMenu asset={v} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
      <AssetPicker
        open={!!picker}
        onClose={() => setPicker(null)}
        multiple={picker === "slides"}
        onPick={(a) => (picker === "ref" ? setRefImage(a[0]) : setSlides((s) => [...s, ...a].slice(0, 60)))}
        title={picker === "ref" ? "Elegir imagen inicial" : "Elegir imágenes para la presentación"}
      />
    </div>
  );
}
