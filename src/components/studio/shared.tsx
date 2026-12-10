"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, Download, Film, Loader2, Upload, XCircle, KeyRound } from "lucide-react";
import { Alert, Badge, Button, Modal, Select, Spinner, cn } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, formatDate } from "@/lib/api-client";
import { JOB_STATUS_LABELS, JOB_TYPE_LABELS } from "@/lib/constants";
import type { AssetDTO, Capability, JobDTO, ProviderDTO } from "@/lib/types";

const CAP_LABEL: Record<Capability, string> = {
  imageGenerate: "generación de imágenes",
  imageEdit: "edición de imágenes con IA",
  video: "generación de video con IA",
  text: "texto y análisis de imágenes",
};

/** Aviso claro de qué falta configurar cuando una capacidad no tiene proveedor. */
export function MissingProviderNotice({ providers, capability, isAdmin }: { providers: ProviderDTO[]; capability: Capability; isAdmin?: boolean }) {
  const candidates = providers.filter((p) => p.capabilities.includes(capability) && p.id !== "local");
  if (providers.some((p) => p.available && p.capabilities.includes(capability) && p.id !== "local")) return null;
  return (
    <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100" data-testid={`missing-${capability}`}>
      <KeyRound className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <p className="font-medium">La {CAP_LABEL[capability]} con IA aún no está activada</p>
        <p className="mt-1 opacity-90">
          Para activarla, configura en el servidor la clave de alguno de estos proveedores:{" "}
          {candidates.map((c, i) => (
            <span key={c.id}>
              <strong>{c.name}</strong>
              {isAdmin && c.envKeys.length > 0 && <code className="ml-1 rounded bg-black/30 px-1">{c.envKeys.join(", ")}</code>}
              {i < candidates.length - 1 ? ", " : "."}
            </span>
          ))}
          {!isAdmin && " Pide al administrador que lo configure."}
        </p>
      </div>
    </div>
  );
}

export function ProviderSelect({
  providers,
  capability,
  value,
  onChange,
  operation,
}: {
  providers: ProviderDTO[];
  capability: Capability;
  value: string;
  onChange: (v: string) => void;
  operation?: string;
}) {
  const options = providers.filter((p) => p.capabilities.includes(capability) && (!operation || p.editOperations.includes(operation)));
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Proveedor de IA">
      <option value="">Automático (recomendado)</option>
      {options.map((p) => (
        <option key={p.id} value={p.id} disabled={!p.available}>
          {p.name}
          {p.models[capability] ? ` · ${p.models[capability]}` : ""}
          {!p.configured ? " — sin configurar" : !p.enabled ? " — desactivado" : ""}
        </option>
      ))}
    </Select>
  );
}

export function JobStatusBadge({ status }: { status: JobDTO["status"] }) {
  const tone = status === "SUCCEEDED" ? "success" : status === "FAILED" ? "danger" : status === "RUNNING" ? "brand" : status === "CANCELED" ? "default" : "warning";
  const Icon = status === "SUCCEEDED" ? CheckCircle2 : status === "FAILED" ? XCircle : status === "RUNNING" ? Loader2 : Clock;
  return (
    <Badge tone={tone}>
      <Icon className={cn("h-3 w-3", status === "RUNNING" && "animate-spin")} />
      {JOB_STATUS_LABELS[status]}
    </Badge>
  );
}

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function elapsed(fromIso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(fromIso).getTime()) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

export function JobRow({ job }: { job: JobDTO }) {
  const pending = job.status === "QUEUED" || job.status === "RUNNING";
  const now = useNow(pending);
  const [canceling, setCanceling] = useState(false);
  const waited = (now - new Date(job.createdAt).getTime()) / 1000;
  async function cancel() {
    setCanceling(true);
    try {
      await api.del(`/api/jobs/${job.id}`);
    } catch {
      /* ya empezó o terminó: el siguiente sondeo lo mostrará */
    } finally {
      setCanceling(false);
    }
  }
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface-2/60 px-3 py-2.5 text-sm" data-testid="job-row" data-status={job.status}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-zinc-200">{JOB_TYPE_LABELS[job.type]}</span>
        <JobStatusBadge status={job.status} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
        <span>{job.provider}</span>
        <span>{formatDate(job.createdAt)}</span>
        {job.attempts > 1 && <span>Intento {job.attempts}</span>}
      </div>
      {job.progress && pending && <p className="text-xs text-violet-300">{job.progress}</p>}
      {job.status === "RUNNING" && <p className="text-xs text-zinc-400" data-testid="job-elapsed">Procesando hace {elapsed(job.startedAt ?? job.createdAt, now)}</p>}
      {job.status === "QUEUED" && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span data-testid="job-queued">
            En cola hace {elapsed(job.createdAt, now)}
            {job.queueAhead ? ` · ${job.queueAhead} trabajo${job.queueAhead > 1 ? "s" : ""} por delante` : ""}
          </span>
          <button type="button" onClick={cancel} disabled={canceling} className="underline hover:text-white">
            Cancelar
          </button>
        </div>
      )}
      {job.status === "QUEUED" && job.attempts === 0 && !job.queueAhead && waited > 30 && (
        <p className="text-xs text-amber-200" data-testid="job-stuck">
          El trabajo no empieza: el procesador de trabajos no está respondiendo. Cierra la app con «Detener» y vuelve a abrirla con «Iniciar».
        </p>
      )}
      {job.error && job.status !== "SUCCEEDED" && <p className="text-xs text-red-300" data-testid="job-error">{job.error}</p>}
    </div>
  );
}

/** Tarjeta de archivo con vista previa. */
export function AssetThumb({ asset, selected, onClick, className }: { asset: AssetDTO; selected?: boolean; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative aspect-square overflow-hidden rounded-xl border bg-surface-2 text-left transition",
        selected ? "border-violet-500 ring-2 ring-violet-500/50" : "border-border hover:border-violet-500/50",
        className,
      )}
      aria-pressed={selected}
      title={asset.title ?? undefined}
    >
      <img src={asset.thumbUrl} alt={asset.title ?? "Imagen"} className="h-full w-full object-cover" loading="lazy" />
      {asset.kind === "VIDEO" && <Film className="absolute right-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />}
      {selected && <CheckCircle2 className="absolute left-1.5 top-1.5 h-5 w-5 rounded-full bg-violet-600 text-white" />}
    </button>
  );
}

/** Sube una imagen a la galería y devuelve el recurso creado. */
export async function uploadImage(file: File, extra: Record<string, string> = {}): Promise<AssetDTO> {
  const fd = new FormData();
  fd.append("file", file);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  const r = await api.form<{ asset: AssetDTO }>("/api/assets", fd);
  return r.asset;
}

export function UploadButton({ onUploaded, label = "Subir imagen", projectId }: { onUploaded: (a: AssetDTO) => void; label?: string; projectId?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        data-testid="upload-input"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setLoading(true);
          try {
            onUploaded(await uploadImage(f, projectId ? { projectId } : {}));
            toast("Imagen subida", "success");
          } catch (err) {
            toast(errorMessage(err), "error");
          } finally {
            setLoading(false);
          }
        }}
      />
      <Button variant="secondary" icon={<Upload className="h-4 w-4" />} loading={loading} onClick={() => ref.current?.click()} type="button">
        {label}
      </Button>
    </>
  );
}

/** Ventana para elegir imágenes de la galería (o subir una nueva). */
export function AssetPicker({
  open,
  onClose,
  onPick,
  multiple,
  kind = "IMAGE",
  title = "Elegir de la galería",
}: {
  open: boolean;
  onClose: () => void;
  onPick: (assets: AssetDTO[]) => void;
  multiple?: boolean;
  kind?: "IMAGE" | "VIDEO";
  title?: string;
}) {
  const [items, setItems] = useState<AssetDTO[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setSelected([]);
    api
      .get<{ items: AssetDTO[] }>(`/api/assets?kind=${kind}&limit=100`)
      .then((r) => setItems(r.items))
      .catch((e) => setError(errorMessage(e)));
  }, [open, kind]);

  const toggle = (a: AssetDTO) => {
    if (!multiple) {
      onPick([a]);
      onClose();
      return;
    }
    setSelected((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : [...s, a.id]));
  };

  return (
    <Modal open={open} onClose={onClose} title={title} wide>
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm text-muted">{multiple ? "Selecciona en el orden deseado." : "Haz clic en una imagen."}</p>
        <UploadButton onUploaded={(a) => setItems((s) => [a, ...(s ?? [])])} />
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {!items ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No hay archivos todavía. Sube uno.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" data-testid="asset-picker-grid">
          {items.map((a) => (
            <div key={a.id} className="relative">
              <AssetThumb asset={a} selected={selected.includes(a.id)} onClick={() => toggle(a)} className="w-full" />
              {multiple && selected.includes(a.id) && (
                <span className="absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-full bg-violet-600 text-xs font-bold">{selected.indexOf(a.id) + 1}</span>
              )}
            </div>
          ))}
        </div>
      )}
      {multiple && (
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!selected.length}
            onClick={() => {
              onPick(selected.map((id) => items!.find((a) => a.id === id)!));
              onClose();
            }}
          >
            Usar {selected.length || ""} seleccionadas
          </Button>
        </div>
      )}
    </Modal>
  );
}

export function DownloadMenu({ asset }: { asset: AssetDTO }) {
  if (asset.kind === "VIDEO")
    return (
      <a href={`${asset.url}?download=1`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs text-zinc-200 hover:bg-surface-2">
        <Download className="h-3.5 w-3.5" /> MP4
      </a>
    );
  return (
    <div className="flex gap-1">
      {(["png", "jpg", "webp"] as const).map((f) => (
        <a key={f} href={`${asset.url}?download=1&format=${f}`} className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs uppercase text-zinc-200 hover:bg-surface-2">
          <Download className="h-3.5 w-3.5" />
          {f}
        </a>
      ))}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
      <AlertTriangle className="h-4 w-4" /> {message}
    </div>
  );
}
