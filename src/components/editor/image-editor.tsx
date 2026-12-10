"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Undo2,
  Redo2,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Crop,
  Type,
  SlidersHorizontal,
  Sparkles,
  Save,
  Download,
  Images,
  Trash2,
  Eraser,
  ScanEye,
  Plus,
  Check,
  X,
} from "lucide-react";
import { Alert, Button, Card, Field, Input, Select, Spinner, Tabs, Textarea, Toggle, cn } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, triggerDownload } from "@/lib/api-client";
import { useJobTracker, useProviders } from "@/lib/hooks";
import { EDIT_LABELS, EDIT_OPERATIONS, type EditOperation } from "@/lib/constants";
import type { AssetDTO, JobDTO } from "@/lib/types";
import { AssetPicker, JobRow, MissingProviderNotice, ProviderSelect, UploadButton, uploadImage } from "@/components/studio/shared";
import { StylePicker } from "@/components/studio/style-picker";
import {
  DEFAULT_ADJ,
  FILTER_PRESETS,
  FONTS,
  canvasToBlob,
  cropCanvas,
  drawText,
  filterString,
  isDefaultAdj,
  loadImage,
  resizeCanvas,
  textBounds,
  toCanvas,
  transformCanvas,
  type Adjustments,
  type TextLayer,
} from "./canvas-utils";

type Tab = "adjust" | "transform" | "text" | "ai";
interface Snapshot {
  base: HTMLCanvasElement;
  assetId: string | null;
  adj: Adjustments;
  texts: TextLayer[];
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ADJ_CONTROLS: { key: keyof Adjustments; label: string; min: number; max: number; step?: number; unit: string }[] = [
  { key: "brightness", label: "Brillo", min: 0, max: 200, unit: "%" },
  { key: "contrast", label: "Contraste", min: 0, max: 200, unit: "%" },
  { key: "saturate", label: "Saturación", min: 0, max: 300, unit: "%" },
  { key: "hue", label: "Tono", min: -180, max: 180, unit: "°" },
  { key: "blur", label: "Desenfoque", min: 0, max: 20, step: 0.5, unit: "px" },
  { key: "grayscale", label: "Escala de grises", min: 0, max: 100, unit: "%" },
  { key: "sepia", label: "Sepia", min: 0, max: 100, unit: "%" },
  { key: "invert", label: "Invertir", min: 0, max: 100, unit: "%" },
];

const CROP_RATIOS: { label: string; value: number | null }[] = [
  { label: "Libre", value: null },
  { label: "1:1", value: 1 },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
];

export function ImageEditor({ isAdmin }: { isAdmin: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const providers = useProviders();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);

  const [base, setBase] = useState<HTMLCanvasElement | null>(null);
  const [assetId, setAssetId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<AssetDTO | null>(null);
  const [adj, setAdj] = useState<Adjustments>(DEFAULT_ADJ);
  const [texts, setTexts] = useState<TextLayer[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [undo, setUndo] = useState<Snapshot[]>([]);
  const [redo, setRedo] = useState<Snapshot[]>([]);
  const [tab, setTab] = useState<Tab>("adjust");
  const [loading, setLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // recorte
  const [cropping, setCropping] = useState(false);
  const [cropRatio, setCropRatio] = useState<number | null>(null);
  const [cropRect, setCropRect] = useState<Rect | null>(null);
  // redimensionar
  const [resizeW, setResizeW] = useState("");
  // IA
  const [op, setOp] = useState<EditOperation>("removeBackground");
  const [aiPrompt, setAiPrompt] = useState("");
  const [editStyle, setEditStyle] = useState<string | null>(null);
  const [searchPrompt, setSearchPrompt] = useState("");
  const [strength, setStrength] = useState(0.7);
  const [provider, setProvider] = useState("");
  const [brush, setBrush] = useState(40);
  const [maskVersion, setMaskVersion] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [description, setDescription] = useState<string | null>(null);
  const [describing, setDescribing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastJob, setLastJob] = useState<JobDTO | null>(null);

  const drag = useRef<{ kind: "crop" | "text" | "mask"; sx: number; sy: number; id?: string; ox?: number; oy?: number; last?: { x: number; y: number } } | null>(null);
  const needsMask = EDIT_LABELS[op].needsMask && tab === "ai";

  // ------------------------------------------------------------- carga
  const loadAsset = useCallback(
    async (a: AssetDTO) => {
      if (a.kind !== "IMAGE") return toast("Sólo se pueden editar imágenes", "error");
      setLoading(true);
      try {
        const img = await loadImage(a.url);
        setBase(toCanvas(img));
        setAssetId(a.id);
        setOrigin(a);
        setAdj(DEFAULT_ADJ);
        setTexts([]);
        setUndo([]);
        setRedo([]);
        setDescription(null);
        setResizeW(String(img.naturalWidth));
        maskRef.current = null;
        router.replace(`/studio/editor?asset=${a.id}`, { scroll: false });
      } catch (e) {
        toast(errorMessage(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [router, toast],
  );

  useEffect(() => {
    const id = params.get("asset");
    if (id && id !== assetId && !base) {
      api
        .get<{ asset: AssetDTO }>(`/api/assets/${id}`)
        .then((r) => loadAsset(r.asset))
        .catch((e) => toast(errorMessage(e), "error"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // máscara del mismo tamaño que la imagen base
  useEffect(() => {
    if (!base) return;
    if (!maskRef.current || maskRef.current.width !== base.width || maskRef.current.height !== base.height) {
      const m = document.createElement("canvas");
      m.width = base.width;
      m.height = base.height;
      maskRef.current = m;
    }
    setResizeW(String(base.width));
  }, [base]);

  // ------------------------------------------------------------- render
  const renderFinal = useCallback((): HTMLCanvasElement | null => {
    if (!base) return null;
    const c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    const ctx = c.getContext("2d")!;
    ctx.filter = filterString(adj);
    ctx.drawImage(base, 0, 0);
    ctx.filter = "none";
    texts.forEach((t) => drawText(ctx, t, c.width, c.height));
    return c;
  }, [base, adj, texts]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !base) return;
    c.width = base.width;
    c.height = base.height;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.filter = filterString(adj);
    ctx.drawImage(base, 0, 0);
    ctx.filter = "none";
    texts.forEach((t) => drawText(ctx, t, c.width, c.height));
    const lw = Math.max(2, c.width / 400);
    if (tab === "text" && selected) {
      const t = texts.find((x) => x.id === selected);
      if (t) {
        const b = textBounds(ctx, t, c.width, c.height);
        ctx.setLineDash([lw * 4, lw * 3]);
        ctx.strokeStyle = "#a78bfa";
        ctx.lineWidth = lw;
        ctx.strokeRect(b.x - lw * 4, b.y - lw * 4, b.w + lw * 8, b.h + lw * 8);
        ctx.setLineDash([]);
      }
    }
    if (cropping && cropRect) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.rect(0, 0, c.width, c.height);
      ctx.rect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.fill("evenodd");
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = lw;
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
    }
    if (needsMask && maskRef.current) {
      ctx.globalAlpha = 0.5;
      ctx.drawImage(maskRef.current, 0, 0);
      ctx.globalAlpha = 1;
    }
  }, [base, adj, texts, selected, tab, cropping, cropRect, needsMask, maskVersion]);

  // ------------------------------------------------------------- historial
  const snapshot = (): Snapshot | null => (base ? { base, assetId, adj, texts } : null);
  const pushHistory = () => {
    const s = snapshot();
    if (s) setUndo((u) => [...u.slice(-24), s]);
    setRedo([]);
  };
  const restore = (s: Snapshot) => {
    setBase(s.base);
    setAssetId(s.assetId);
    setAdj(s.adj);
    setTexts(s.texts);
  };
  const doUndo = () => {
    const prev = undo[undo.length - 1];
    const cur = snapshot();
    if (!prev || !cur) return;
    setUndo((u) => u.slice(0, -1));
    setRedo((r) => [...r, cur]);
    restore(prev);
  };
  const doRedo = () => {
    const next = redo[redo.length - 1];
    const cur = snapshot();
    if (!next || !cur) return;
    setRedo((r) => r.slice(0, -1));
    setUndo((u) => [...u, cur]);
    restore(next);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement)?.tagName === "TEXTAREA" || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const bake = (next: HTMLCanvasElement) => {
    pushHistory();
    setBase(next);
    setAssetId(null);
  };

  // ------------------------------------------------------------- puntero
  const toImage = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * base!.width) / r.width, y: ((e.clientY - r.top) * base!.height) / r.height };
  };

  const paint = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const m = maskRef.current;
    if (!m) return;
    const ctx = m.getContext("2d")!;
    ctx.strokeStyle = "rgb(255,0,90)";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = (brush * base!.width) / 800;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    setMaskVersion((v) => v + 1);
  };

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!base) return;
    const p = toImage(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (cropping) {
      drag.current = { kind: "crop", sx: p.x, sy: p.y };
      setCropRect({ x: p.x, y: p.y, w: 0, h: 0 });
    } else if (tab === "text") {
      const ctx = canvasRef.current!.getContext("2d")!;
      const hit = [...texts].reverse().find((t) => {
        const b = textBounds(ctx, t, base.width, base.height);
        return p.x >= b.x - 10 && p.x <= b.x + b.w + 10 && p.y >= b.y - 10 && p.y <= b.y + b.h + 10;
      });
      setSelected(hit?.id ?? null);
      if (hit) drag.current = { kind: "text", sx: p.x, sy: p.y, id: hit.id, ox: hit.x, oy: hit.y };
    } else if (needsMask) {
      drag.current = { kind: "mask", sx: p.x, sy: p.y, last: p };
      paint(p, { x: p.x + 0.1, y: p.y + 0.1 });
    }
  };

  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || !base) return;
    const p = toImage(e);
    if (d.kind === "crop") {
      const w = p.x - d.sx;
      let h = p.y - d.sy;
      if (cropRatio) h = (Math.abs(w) / cropRatio) * Math.sign(h || 1);
      const x = Math.max(0, Math.min(d.sx, d.sx + w));
      const y = Math.max(0, Math.min(d.sy, d.sy + h));
      setCropRect({ x, y, w: Math.min(Math.abs(w), base.width - x), h: Math.min(Math.abs(h), base.height - y) });
    } else if (d.kind === "text" && d.id) {
      const nx = d.ox! + (p.x - d.sx) / base.width;
      const ny = d.oy! + (p.y - d.sy) / base.height;
      setTexts((ts) => ts.map((t) => (t.id === d.id ? { ...t, x: Math.min(1, Math.max(0, nx)), y: Math.min(1, Math.max(0, ny)) } : t)));
    } else if (d.kind === "mask") {
      paint(d.last!, p);
      d.last = p;
    }
  };
  const onUp = () => {
    drag.current = null;
  };

  // ------------------------------------------------------------- acciones
  const applyCrop = () => {
    if (!base || !cropRect || cropRect.w < 4 || cropRect.h < 4) return toast("Dibuja un área de recorte sobre la imagen", "error");
    bake(cropCanvas(base, cropRect));
    setCropping(false);
    setCropRect(null);
  };

  const applyResize = () => {
    const w = Number(resizeW);
    if (!base || !w || w < 16 || w > 8192) return toast("Ancho no válido (16–8192 px)", "error");
    bake(resizeCanvas(base, w, Math.round((w * base.height) / base.width)));
  };

  const addText = () => {
    const t: TextLayer = { id: crypto.randomUUID(), text: "Tu texto", x: 0.5, y: 0.5, size: 0.08, color: "#ffffff", font: FONTS[0].value, bold: true, shadow: true, align: "center" };
    pushHistory();
    setTexts((ts) => [...ts, t]);
    setSelected(t.id);
  };
  const sel = texts.find((t) => t.id === selected);
  const updateSel = (patch: Partial<TextLayer>) => setTexts((ts) => ts.map((t) => (t.id === selected ? { ...t, ...patch } : t)));

  /** Garantiza que el estado actual exista como archivo en el servidor (necesario para IA y guardar). */
  const ensureAsset = async (): Promise<string> => {
    if (assetId && isDefaultAdj(adj) && texts.length === 0) return assetId;
    const final = renderFinal()!;
    const blob = await canvasToBlob(final);
    const asset = await uploadImage(new File([blob], "editada.png", { type: "image/png" }), {
      source: "EDITED",
      ...(origin ? { sourceAssetId: origin.id } : {}),
    });
    pushHistory();
    setBase(final);
    setAdj(DEFAULT_ADJ);
    setTexts([]);
    setAssetId(asset.id);
    return asset.id;
  };

  const save = async () => {
    setSaving(true);
    try {
      if (assetId && isDefaultAdj(adj) && texts.length === 0 && undo.length === 0) {
        toast("No hay cambios que guardar", "info");
      } else {
        await ensureAsset();
        toast("Imagen guardada en tu galería", "success");
      }
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const download = async (type: "png" | "jpg") => {
    const c = renderFinal();
    if (!c) return;
    let out = c;
    if (type === "jpg") {
      out = document.createElement("canvas");
      out.width = c.width;
      out.height = c.height;
      const ctx = out.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(c, 0, 0);
    }
    const blob = await canvasToBlob(out, type === "jpg" ? "image/jpeg" : "image/png");
    triggerDownload(URL.createObjectURL(blob), `imagen-editada.${type}`);
  };

  const tracker = useJobTracker(async (job, assets) => {
    setLastJob(job);
    setAiBusy(false);
    if (job.status === "SUCCEEDED" && assets[0]) {
      try {
        const img = await loadImage(assets[0].url);
        pushHistory();
        setBase(toCanvas(img));
        setAssetId(assets[0].id);
        setAdj(DEFAULT_ADJ);
        setTexts([]);
        clearMask();
        toast("Edición con IA aplicada y guardada en la galería", "success");
      } catch (e) {
        toast(errorMessage(e), "error");
      }
    } else if (job.status === "FAILED") toast(job.error ?? "La edición falló", "error");
  });

  const clearMask = () => {
    const m = maskRef.current;
    if (m) m.getContext("2d")!.clearRect(0, 0, m.width, m.height);
    setMaskVersion((v) => v + 1);
  };

  const maskBlob = async (): Promise<Blob | null> => {
    const m = maskRef.current;
    if (!m) return null;
    const data = m.getContext("2d")!.getImageData(0, 0, m.width, m.height).data;
    let painted = false;
    for (let i = 3; i < data.length; i += 4 * 97) if (data[i] > 0) { painted = true; break; }
    if (!painted) return null;
    const out = document.createElement("canvas");
    out.width = m.width;
    out.height = m.height;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(m, 0, 0);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, out.width, out.height);
    return canvasToBlob(out);
  };

  const runAi = async () => {
    setAiBusy(true);
    try {
      const meta = EDIT_LABELS[op];
      let mask: Blob | null = null;
      if (meta.needsMask) {
        mask = await maskBlob();
        if (!mask) throw new Error("Pinta sobre la imagen la zona que quieres modificar");
      }
      const id = await ensureAsset();
      const fd = new FormData();
      fd.append("assetId", id);
      fd.append("operation", op);
      if (aiPrompt) fd.append("prompt", aiPrompt);
      if (op === "searchReplace") fd.append("searchPrompt", searchPrompt);
      if (op === "restyle") fd.append("strength", String(strength));
      if (provider) fd.append("provider", provider);
      if (mask) fd.append("mask", new File([mask], "mask.png", { type: "image/png" }));
      const r = await api.form<{ job: JobDTO }>("/api/edit/image", fd);
      setLastJob(r.job);
      tracker.track(r.job);
    } catch (e) {
      toast(errorMessage(e), "error");
      setAiBusy(false);
    }
  };

  const describe = async () => {
    setDescribing(true);
    try {
      const id = await ensureAsset();
      const r = await api.post<{ text: string }>(`/api/assets/${id}/describe`, {});
      setDescription(r.text);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setDescribing(false);
    }
  };

  const plist = providers.data?.providers ?? [];
  const opAvailable = (o: EditOperation) => plist.some((p) => p.available && p.editOperations.includes(o));
  const hasText = plist.some((p) => p.available && p.capabilities.includes("text"));
  const job = lastJob ? (tracker.jobs[lastJob.id] ?? lastJob) : null;

  // ------------------------------------------------------------- UI
  if (!base) {
    return (
      <Card className="flex flex-col items-center justify-center py-16 text-center">
        {loading ? (
          <Spinner className="h-8 w-8" />
        ) : (
          <>
            <Images className="mb-4 h-12 w-12 text-zinc-500" />
            <p className="text-lg font-medium">Abre una imagen para empezar</p>
            <p className="mt-1 max-w-md text-sm text-muted">Sube una foto desde tu equipo o elige una de tu galería. Formatos: PNG, JPG, WEBP, GIF.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <UploadButton onUploaded={loadAsset} label="Subir desde mi equipo" />
              <Button variant="outline" icon={<Images className="h-4 w-4" />} onClick={() => setPickerOpen(true)}>
                Elegir de la galería
              </Button>
            </div>
          </>
        )}
        <AssetPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={(a) => loadAsset(a[0])} />
      </Card>
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={<Undo2 className="h-4 w-4" />} onClick={doUndo} disabled={!undo.length} aria-label="Deshacer">
            Deshacer
          </Button>
          <Button size="sm" variant="secondary" icon={<Redo2 className="h-4 w-4" />} onClick={doRedo} disabled={!redo.length} aria-label="Rehacer">
            Rehacer
          </Button>
          <span className="text-xs text-muted" data-testid="image-size">
            {base.width} × {base.height} px
          </span>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" icon={<Images className="h-4 w-4" />} onClick={() => setPickerOpen(true)}>
              Abrir otra
            </Button>
            <Button size="sm" variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => download("png")}>
              PNG
            </Button>
            <Button size="sm" variant="outline" icon={<Download className="h-4 w-4" />} onClick={() => download("jpg")}>
              JPG
            </Button>
            <Button size="sm" icon={<Save className="h-4 w-4" />} onClick={save} loading={saving}>
              Guardar
            </Button>
          </div>
        </div>
        <div className="checker relative flex min-h-[320px] items-center justify-center overflow-hidden rounded-2xl border border-border p-2">
          <canvas
            ref={canvasRef}
            data-testid="editor-canvas"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            className={cn("max-h-[72vh] max-w-full touch-none object-contain", (cropping || needsMask) && "cursor-crosshair", tab === "text" && "cursor-move")}
            style={{ width: "auto", height: "auto" }}
          />
          {aiBusy && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 text-sm">
              <Spinner className="h-8 w-8" />
              {job?.progress ?? "Procesando con IA…"}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <Tabs<Tab>
          value={tab}
          onChange={(t) => {
            setTab(t);
            setCropping(false);
            setCropRect(null);
          }}
          items={[
            { value: "adjust", label: "Ajustes", icon: <SlidersHorizontal className="h-4 w-4" /> },
            { value: "transform", label: "Transformar", icon: <Crop className="h-4 w-4" /> },
            { value: "text", label: "Texto", icon: <Type className="h-4 w-4" /> },
            { value: "ai", label: "IA", icon: <Sparkles className="h-4 w-4" /> },
          ]}
        />

        {tab === "adjust" && (
          <Card className="space-y-4">
            <div className="grid grid-cols-4 gap-2">
              {FILTER_PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => setAdj({ ...DEFAULT_ADJ, ...p.adj })}
                  className="rounded-lg border border-border px-1 py-1.5 text-xs text-zinc-300 hover:border-violet-500 hover:text-white"
                >
                  {p.name}
                </button>
              ))}
            </div>
            {ADJ_CONTROLS.map((c) => (
              <div key={c.key}>
                <div className="mb-1 flex justify-between text-xs text-zinc-400">
                  <label htmlFor={`adj-${c.key}`}>{c.label}</label>
                  <span>
                    {adj[c.key]}
                    {c.unit}
                  </span>
                </div>
                <input
                  id={`adj-${c.key}`}
                  type="range"
                  min={c.min}
                  max={c.max}
                  step={c.step ?? 1}
                  value={adj[c.key]}
                  onChange={(e) => setAdj((a) => ({ ...a, [c.key]: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setAdj(DEFAULT_ADJ)}>
              Restablecer ajustes
            </Button>
          </Card>
        )}

        {tab === "transform" && (
          <Card className="space-y-5">
            <div className="grid grid-cols-4 gap-2">
              <Button variant="secondary" size="sm" onClick={() => bake(transformCanvas(base, "rotL"))} aria-label="Rotar a la izquierda">
                <RotateCcw className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => bake(transformCanvas(base, "rotR"))} aria-label="Rotar a la derecha">
                <RotateCw className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => bake(transformCanvas(base, "flipH"))} aria-label="Voltear horizontal">
                <FlipHorizontal2 className="h-4 w-4" />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => bake(transformCanvas(base, "flipV"))} aria-label="Voltear vertical">
                <FlipVertical2 className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-sm font-medium">Recortar</p>
              <div className="flex flex-wrap gap-1.5">
                {CROP_RATIOS.map((r) => (
                  <button
                    key={r.label}
                    onClick={() => setCropRatio(r.value)}
                    className={cn("rounded-lg border px-2.5 py-1 text-xs", cropRatio === r.value ? "border-violet-500 bg-violet-600/20" : "border-border text-zinc-400")}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              {!cropping ? (
                <Button size="sm" variant="secondary" icon={<Crop className="h-4 w-4" />} onClick={() => setCropping(true)}>
                  Seleccionar área
                </Button>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted">Arrastra sobre la imagen para marcar el área.</p>
                  <div className="flex gap-2">
                    <Button size="sm" icon={<Check className="h-4 w-4" />} onClick={applyCrop}>
                      Aplicar recorte
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<X className="h-4 w-4" />}
                      onClick={() => {
                        setCropping(false);
                        setCropRect(null);
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-sm font-medium">Redimensionar</p>
              <div className="flex items-center gap-2">
                <Input aria-label="Ancho en píxeles" inputMode="numeric" value={resizeW} onChange={(e) => setResizeW(e.target.value.replace(/\D/g, ""))} className="w-28" />
                <span className="text-sm text-muted">× {resizeW ? Math.round((Number(resizeW) * base.height) / base.width) : "—"} px</span>
                <Button size="sm" variant="secondary" onClick={applyResize}>
                  Aplicar
                </Button>
              </div>
            </div>
          </Card>
        )}

        {tab === "text" && (
          <Card className="space-y-4">
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={addText}>
              Añadir texto
            </Button>
            {texts.length === 0 && <p className="text-sm text-muted">Añade un texto y arrástralo sobre la imagen para colocarlo.</p>}
            {sel && (
              <div className="space-y-3">
                <Textarea aria-label="Contenido del texto" value={sel.text} onChange={(e) => updateSel({ text: e.target.value })} rows={2} />
                <div className="grid grid-cols-2 gap-2">
                  <Select aria-label="Fuente" value={sel.font} onChange={(e) => updateSel({ font: e.target.value })}>
                    {FONTS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </Select>
                  <Select aria-label="Alineación" value={sel.align} onChange={(e) => updateSel({ align: e.target.value as CanvasTextAlign })}>
                    <option value="left">Izquierda</option>
                    <option value="center">Centro</option>
                    <option value="right">Derecha</option>
                  </Select>
                </div>
                <div className="flex items-center gap-3">
                  <input type="color" aria-label="Color" value={sel.color} onChange={(e) => updateSel({ color: e.target.value })} className="h-9 w-12 cursor-pointer rounded border border-border bg-transparent" />
                  <input type="range" aria-label="Tamaño" min={0.02} max={0.3} step={0.005} value={sel.size} onChange={(e) => updateSel({ size: Number(e.target.value) })} className="flex-1" />
                </div>
                <Toggle label="Negrita" checked={sel.bold} onChange={(v) => updateSel({ bold: v })} />
                <Toggle label="Sombra" checked={sel.shadow} onChange={(v) => updateSel({ shadow: v })} />
                <Button
                  size="sm"
                  variant="danger"
                  icon={<Trash2 className="h-4 w-4" />}
                  onClick={() => {
                    pushHistory();
                    setTexts((ts) => ts.filter((t) => t.id !== selected));
                    setSelected(null);
                  }}
                >
                  Eliminar texto
                </Button>
              </div>
            )}
            {texts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                {texts.map((t) => (
                  <button key={t.id} onClick={() => setSelected(t.id)} className={cn("max-w-full truncate rounded-lg border px-2 py-1 text-xs", t.id === selected ? "border-violet-500" : "border-border text-zinc-400")}>
                    {t.text || "(vacío)"}
                  </button>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === "ai" && (
          <Card className="space-y-4">
            {providers.data && <MissingProviderNotice providers={plist} capability="imageEdit" isAdmin={isAdmin} />}
            <Field label="Operación" htmlFor="ai-op">
              <Select id="ai-op" value={op} onChange={(e) => setOp(e.target.value as EditOperation)}>
                {EDIT_OPERATIONS.map((o) => (
                  <option key={o} value={o}>
                    {EDIT_LABELS[o].label}
                    {!opAvailable(o) ? " — no disponible" : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="text-xs text-muted">{EDIT_LABELS[op].description}</p>
            {op === "searchReplace" && (
              <Field label="Buscar (objeto a reemplazar)" htmlFor="ai-search">
                <Input id="ai-search" value={searchPrompt} onChange={(e) => setSearchPrompt(e.target.value)} placeholder="el perro" />
              </Field>
            )}
            {(EDIT_LABELS[op].needsPrompt || op === "variation") && (
              <Field label={op === "searchReplace" ? "Reemplazar por" : "Descripción"} htmlFor="ai-prompt">
                <Textarea id="ai-prompt" value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} rows={3} placeholder={op === "restyle" ? "acuarela suave con tonos pastel" : "un gato naranja sentado"} />
              </Field>
            )}
            {op === "restyle" && (
              <StylePicker
                id="edit-style"
                value={editStyle}
                onChange={(id, st) => {
                  setEditStyle(id);
                  if (st) setAiPrompt(st.promptSuffix);
                }}
              />
            )}
            {op === "restyle" && (
              <div>
                <div className="mb-1 flex justify-between text-xs text-zinc-400">
                  <label htmlFor="ai-strength">Intensidad</label>
                  <span>{Math.round(strength * 100)}%</span>
                </div>
                <input id="ai-strength" type="range" min={0.1} max={1} step={0.05} value={strength} onChange={(e) => setStrength(Number(e.target.value))} className="w-full" />
              </div>
            )}
            {needsMask && (
              <div className="space-y-2 rounded-xl border border-border p-3">
                <p className="text-xs text-muted">Pinta sobre la imagen la zona a modificar.</p>
                <div className="flex items-center gap-3">
                  <label htmlFor="brush" className="text-xs text-zinc-400">
                    Pincel
                  </label>
                  <input id="brush" type="range" min={5} max={150} value={brush} onChange={(e) => setBrush(Number(e.target.value))} className="flex-1" />
                  <Button size="sm" variant="ghost" icon={<Eraser className="h-4 w-4" />} onClick={clearMask}>
                    Borrar
                  </Button>
                </div>
              </div>
            )}
            <Field label="Proveedor" htmlFor="ai-provider">
              <ProviderSelect providers={plist} capability="imageEdit" value={provider} onChange={setProvider} operation={op} />
            </Field>
            <Button className="w-full" icon={<Sparkles className="h-4 w-4" />} onClick={runAi} loading={aiBusy} disabled={!opAvailable(op)}>
              Aplicar con IA
            </Button>
            {job && <JobRow job={job} />}
            <div className="border-t border-border pt-4">
              <Button variant="secondary" size="sm" icon={<ScanEye className="h-4 w-4" />} onClick={describe} loading={describing} disabled={!hasText}>
                Analizar imagen con IA
              </Button>
              {!hasText && <p className="mt-2 text-xs text-muted">Requiere un proveedor de texto/visión (Anthropic u OpenAI).</p>}
              {description && (
                <div className="mt-3">
                  <Alert tone="info">
                    <span data-testid="description">{description}</span>
                  </Alert>
                </div>
              )}
            </div>
          </Card>
        )}
      </div>
      <AssetPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={(a) => loadAsset(a[0])} />
    </div>
  );
}
