"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Download, FileText, ImagePlus, Images, Save, Sparkles, Wand2, X, CheckCircle2 } from "lucide-react";
import { Button, Card, Field, Input, Select, Textarea, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, downloadFromPost, errorMessage } from "@/lib/api-client";
import { useJobTracker, useProjects, useProviders } from "@/lib/hooks";
import { FLYER_FONTS, FLYER_SIZES, FLYER_TEMPLATES, type FlyerData, type FlyerFont, type FlyerSize } from "@/lib/flyer";
import type { AspectRatio } from "@/lib/constants";
import type { AssetDTO, JobDTO } from "@/lib/types";
import { AssetPicker, JobRow } from "@/components/studio/shared";
import { FlyerPreview } from "./flyer-preview";
import { StylePicker } from "@/components/studio/style-picker";
import { ReferencePicker } from "@/components/studio/reference-picker";

interface Flyer {
  id: string;
  name: string;
  templateId: string;
  data: FlyerData;
  projectId: string | null;
}

const SIZE_TO_ASPECT: Record<FlyerSize, AspectRatio> = { post: "1:1", story: "9:16", letter: "3:4", landscape: "16:9" };
const TONES = ["profesional", "divertido", "elegante", "urgente", "cercano"] as const;

export function FlyerEditor({ id }: { id: string }) {
  const toast = useToast();
  const providers = useProviders();
  const projects = useProjects();
  const [flyer, setFlyer] = useState<Flyer | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [picker, setPicker] = useState<"background" | "logo" | null>(null);
  const [brief, setBrief] = useState("");
  const [tone, setTone] = useState<(typeof TONES)[number]>("profesional");
  const [copyLoading, setCopyLoading] = useState(false);
  const [bgPrompt, setBgPrompt] = useState("");
  const [bgStyle, setBgStyle] = useState<string | null>(null);
  const [bgRefs, setBgRefs] = useState<AssetDTO[]>([]);
  const [bgJob, setBgJob] = useState<JobDTO | null>(null);

  useEffect(() => {
    api
      .get<{ flyer: Flyer }>(`/api/flyers/${id}`)
      .then((r) => setFlyer(r.flyer))
      .catch((e) => toast(errorMessage(e), "error"));
  }, [id, toast]);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const tracker = useJobTracker((job, assets) => {
    setBgJob(job);
    if (job.status === "SUCCEEDED" && assets[0]) {
      setData({ backgroundAssetId: assets[0].id });
      toast("Fondo generado con IA", "success");
    } else if (job.status === "FAILED") toast(job.error ?? "No se pudo generar el fondo", "error");
  });

  if (!flyer) return <Spinner />;
  const d = flyer.data;
  const list = providers.data?.providers ?? [];
  const hasText = list.some((p) => p.available && p.capabilities.includes("text"));
  const hasImage = list.some((p) => p.available && p.capabilities.includes("imageGenerate"));

  function setData(patch: Partial<FlyerData>) {
    setFlyer((f) => (f ? { ...f, data: { ...f.data, ...patch } } : f));
    setDirty(true);
  }
  function setPalette(k: keyof FlyerData["palette"], v: string) {
    setData({ palette: { ...d.palette, [k]: v } });
  }

  async function save(silent = false): Promise<boolean> {
    setSaving(true);
    try {
      const r = await api.put<{ flyer: Flyer }>(`/api/flyers/${id}`, { name: flyer!.name, templateId: flyer!.templateId, data: flyer!.data, projectId: flyer!.projectId });
      setFlyer(r.flyer);
      setDirty(false);
      if (!silent) toast("Flyer guardado", "success");
      return true;
    } catch (e) {
      toast(errorMessage(e), "error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function exportAs(kind: "png" | "pdf" | "gallery") {
    setExporting(kind);
    try {
      if (dirty && !(await save(true))) return;
      if (kind === "gallery") {
        await api.post<{ asset: AssetDTO }>(`/api/flyers/${id}/export`, { format: "png", save: true });
        toast("Flyer guardado en la galería", "success");
      } else {
        await downloadFromPost(`/api/flyers/${id}/export`, { format: kind }, `${flyer!.name}.${kind}`);
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setExporting(null);
    }
  }

  async function writeCopy() {
    setCopyLoading(true);
    try {
      const r = await api.post<{ copy: { title: string; subtitle: string; body: string; cta: string; imagePrompt: string } }>("/api/flyers/copy", { brief, tone });
      setData({ title: r.copy.title, subtitle: r.copy.subtitle, body: r.copy.body, cta: r.copy.cta });
      setBgPrompt(r.copy.imagePrompt);
      toast("Textos generados con IA", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setCopyLoading(false);
    }
  }

  async function generateBackground() {
    try {
      const r = await api.post<{ job: JobDTO }>("/api/generate/image", {
        prompt: `${bgPrompt}. Background image for a flyer, no text, no letters, ample empty space for typography`,
        aspectRatio: SIZE_TO_ASPECT[d.size],
        count: 1,
        styleId: bgStyle,
        referenceAssetIds: bgRefs.length ? bgRefs.map((r) => r.id) : undefined,
        projectId: flyer!.projectId,
      });
      setBgJob(r.job);
      tracker.track(r.job);
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  const job = bgJob ? (tracker.jobs[bgJob.id] ?? bgJob) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/studio/flyers" className="inline-flex items-center gap-1 text-sm text-muted hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Flyers
        </Link>
        <Input
          aria-label="Nombre del flyer"
          value={flyer.name}
          onChange={(e) => {
            setFlyer({ ...flyer, name: e.target.value });
            setDirty(true);
          }}
          className="h-9 max-w-xs"
        />
        <span className="text-xs text-muted" data-testid="save-state">
          {dirty ? "Cambios sin guardar" : <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Guardado</span>}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={<Save className="h-4 w-4" />} onClick={() => save()} loading={saving} disabled={!dirty}>
            Guardar
          </Button>
          <Button size="sm" variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => exportAs("png")} loading={exporting === "png"}>
            PNG
          </Button>
          <Button size="sm" variant="outline" icon={<FileText className="h-4 w-4" />} onClick={() => exportAs("pdf")} loading={exporting === "pdf"}>
            PDF
          </Button>
          <Button size="sm" icon={<Images className="h-4 w-4" />} onClick={() => exportAs("gallery")} loading={exporting === "gallery"}>
            A la galería
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto lg:pr-1">
          <Card className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Wand2 className="h-4 w-4 text-violet-300" /> Redactar con IA
            </p>
            <Textarea aria-label="Describe tu flyer" value={brief} onChange={(e) => setBrief(e.target.value)} rows={3} placeholder="Inauguración de mi cafetería el sábado 10 a las 10:00 en Calle Mayor 1, con 2x1 en cafés" />
            <div className="flex gap-2">
              <Select aria-label="Tono" value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>
                {TONES.map((t) => (
                  <option key={t} value={t}>
                    Tono {t}
                  </option>
                ))}
              </Select>
              <Button onClick={writeCopy} loading={copyLoading} disabled={brief.trim().length < 5 || !hasText} icon={<Sparkles className="h-4 w-4" />}>
                Generar
              </Button>
            </div>
            {!hasText && <p className="text-xs text-amber-200">Requiere configurar Anthropic u OpenAI en el servidor.</p>}
          </Card>

          <Card className="space-y-3">
            <p className="text-sm font-semibold">Diseño</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Plantilla" htmlFor="tpl">
                <Select
                  id="tpl"
                  value={flyer.templateId}
                  onChange={(e) => {
                    setFlyer({ ...flyer, templateId: e.target.value });
                    setDirty(true);
                  }}
                >
                  {FLYER_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Tamaño" htmlFor="size">
                <Select id="size" value={d.size} onChange={(e) => setData({ size: e.target.value as FlyerSize })}>
                  {(Object.keys(FLYER_SIZES) as FlyerSize[]).map((s) => (
                    <option key={s} value={s}>
                      {FLYER_SIZES[s].label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Tipografía" htmlFor="font">
              <Select id="font" value={d.font} onChange={(e) => setData({ font: e.target.value as FlyerFont })}>
                {(Object.keys(FLYER_FONTS) as FlyerFont[]).map((f) => (
                  <option key={f} value={f}>
                    {FLYER_FONTS[f].label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-4 gap-2">
              {(["primary", "secondary", "text", "background"] as const).map((k) => (
                <label key={k} className="text-center text-[11px] text-muted">
                  <input type="color" value={d.palette[k]} onChange={(e) => setPalette(k, e.target.value)} className="mb-1 h-10 w-full cursor-pointer rounded-lg border border-border bg-transparent" aria-label={`Color ${k}`} />
                  {{ primary: "Principal", secondary: "Acento", text: "Texto", background: "Fondo" }[k]}
                </label>
              ))}
            </div>
            <Field label="Proyecto" htmlFor="flyer-project">
              <Select
                id="flyer-project"
                value={flyer.projectId ?? ""}
                onChange={(e) => {
                  setFlyer({ ...flyer, projectId: e.target.value || null });
                  setDirty(true);
                }}
              >
                <option value="">Sin proyecto</option>
                {projects.data?.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          </Card>

          <Card className="space-y-3">
            <p className="text-sm font-semibold">Textos</p>
            <Field label="Título" htmlFor="f-title">
              <Input id="f-title" value={d.title} maxLength={120} onChange={(e) => setData({ title: e.target.value })} />
            </Field>
            <Field label="Subtítulo" htmlFor="f-sub">
              <Input id="f-sub" value={d.subtitle} maxLength={200} onChange={(e) => setData({ subtitle: e.target.value })} />
            </Field>
            <Field label="Detalles" htmlFor="f-body" hint="Una línea por dato">
              <Textarea id="f-body" value={d.body} maxLength={600} rows={4} onChange={(e) => setData({ body: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Botón / CTA" htmlFor="f-cta">
                <Input id="f-cta" value={d.cta} maxLength={60} onChange={(e) => setData({ cta: e.target.value })} />
              </Field>
              <Field label="Pie" htmlFor="f-footer">
                <Input id="f-footer" value={d.footer} maxLength={160} onChange={(e) => setData({ footer: e.target.value })} />
              </Field>
            </div>
          </Card>

          <Card className="space-y-3">
            <p className="text-sm font-semibold">Imagen de fondo</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={<Images className="h-4 w-4" />} onClick={() => setPicker("background")}>
                Elegir imagen
              </Button>
              {d.backgroundAssetId && (
                <Button size="sm" variant="ghost" icon={<X className="h-4 w-4" />} onClick={() => setData({ backgroundAssetId: null })}>
                  Quitar
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Input aria-label="Prompt del fondo" value={bgPrompt} onChange={(e) => setBgPrompt(e.target.value)} placeholder="Describe el fondo a generar" />
              <Button size="md" icon={<ImagePlus className="h-4 w-4" />} onClick={generateBackground} disabled={bgPrompt.trim().length < 3 || !hasImage || tracker.busy} loading={tracker.busy}>
                IA
              </Button>
            </div>
            <StylePicker id="flyer-style" value={bgStyle} onChange={setBgStyle} />
            <ReferencePicker value={bgRefs} onChange={setBgRefs} />
            {!hasImage && <p className="text-xs text-amber-200">Para generar fondos con IA configura un proveedor de imágenes.</p>}
            {job && <JobRow job={job} />}
            <div>
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <label htmlFor="overlay">Oscurecer fondo</label>
                <span>{Math.round(d.overlayOpacity * 100)}%</span>
              </div>
              <input id="overlay" type="range" min={0} max={1} step={0.05} value={d.overlayOpacity} onChange={(e) => setData({ overlayOpacity: Number(e.target.value) })} className="w-full" />
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <Button size="sm" variant="secondary" onClick={() => setPicker("logo")}>
                {d.logoAssetId ? "Cambiar logotipo" : "Añadir logotipo"}
              </Button>
              {d.logoAssetId && (
                <Button size="sm" variant="ghost" onClick={() => setData({ logoAssetId: null })}>
                  Quitar logo
                </Button>
              )}
            </div>
          </Card>
        </div>

        <div className="flex items-start justify-center rounded-2xl border border-border bg-surface-2/40 p-4 sm:p-8" data-testid="flyer-preview">
          <FlyerPreview templateId={flyer.templateId} data={d} className={d.size === "story" ? "w-full max-w-sm" : d.size === "landscape" ? "w-full" : "w-full max-w-xl"} />
        </div>
      </div>

      <AssetPicker
        open={!!picker}
        onClose={() => setPicker(null)}
        onPick={(a) => setData(picker === "logo" ? { logoAssetId: a[0].id } : { backgroundAssetId: a[0].id })}
        title={picker === "logo" ? "Elegir logotipo" : "Elegir fondo"}
      />
    </div>
  );
}
