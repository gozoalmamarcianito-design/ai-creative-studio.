"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Heart, Images, Pencil, Search, Trash2, FolderInput, ScanEye } from "lucide-react";
import { Badge, Button, EmptyState, Input, Modal, Select, Spinner, cn, Alert } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, formatBytes, formatDate } from "@/lib/api-client";
import { useProjects } from "@/lib/hooks";
import type { AssetDTO } from "@/lib/types";
import { DownloadMenu, UploadButton } from "./shared";

const SOURCE_LABELS: Record<AssetDTO["source"], string> = { UPLOAD: "Subida", GENERATED: "Generada", EDITED: "Editada", FLYER: "Flyer", VIDEO: "Video" };

export function Gallery({ projectId }: { projectId?: string }) {
  const toast = useToast();
  const projects = useProjects();
  const [items, setItems] = useState<AssetDTO[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState("");
  const [source, setSource] = useState("");
  const [fav, setFav] = useState(false);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<AssetDTO | null>(null);
  const [desc, setDesc] = useState<string | null>(null);
  const [describing, setDescribing] = useState(false);

  const buildUrl = useCallback(
    (c?: string | null) => {
      const p = new URLSearchParams({ limit: "40" });
      if (kind) p.set("kind", kind);
      if (source) p.set("source", source);
      if (fav) p.set("favorite", "1");
      if (query) p.set("q", query);
      if (projectId) p.set("projectId", projectId);
      if (c) p.set("cursor", c);
      return `/api/assets?${p}`;
    },
    [kind, source, fav, query, projectId],
  );

  useEffect(() => {
    setLoading(true);
    api
      .get<{ items: AssetDTO[]; nextCursor: string | null }>(buildUrl())
      .then((r) => {
        setItems(r.items);
        setCursor(r.nextCursor);
      })
      .catch((e) => toast(errorMessage(e), "error"))
      .finally(() => setLoading(false));
  }, [buildUrl, toast]);

  async function more() {
    const r = await api.get<{ items: AssetDTO[]; nextCursor: string | null }>(buildUrl(cursor));
    setItems((s) => [...s, ...r.items]);
    setCursor(r.nextCursor);
  }

  async function patch(a: AssetDTO, body: Record<string, unknown>) {
    try {
      const r = await api.patch<{ asset: AssetDTO }>(`/api/assets/${a.id}`, body);
      setItems((s) => s.map((x) => (x.id === a.id ? r.asset : x)));
      if (open?.id === a.id) setOpen(r.asset);
      return r.asset;
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function remove(a: AssetDTO) {
    if (!confirm("¿Eliminar este archivo definitivamente?")) return;
    try {
      await api.del(`/api/assets/${a.id}`);
      setItems((s) => s.filter((x) => x.id !== a.id));
      setOpen(null);
      toast("Archivo eliminado", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  async function describe(a: AssetDTO) {
    setDescribing(true);
    try {
      const r = await api.post<{ text: string }>(`/api/assets/${a.id}/describe`, {});
      setDesc(r.text);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setDescribing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q.trim());
          }}
          className="relative min-w-52 flex-1"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título o prompt…" className="pl-9" />
        </form>
        <Select aria-label="Tipo" value={kind} onChange={(e) => setKind(e.target.value)} className="w-36">
          <option value="">Todo</option>
          <option value="IMAGE">Imágenes</option>
          <option value="VIDEO">Videos</option>
        </Select>
        <Select aria-label="Origen" value={source} onChange={(e) => setSource(e.target.value)} className="w-36">
          <option value="">Cualquier origen</option>
          {Object.entries(SOURCE_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Button variant={fav ? "primary" : "secondary"} icon={<Heart className="h-4 w-4" />} onClick={() => setFav((f) => !f)} aria-pressed={fav}>
          Favoritos
        </Button>
        <UploadButton onUploaded={(a) => setItems((s) => [a, ...s])} projectId={projectId} />
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={<Images className="h-8 w-8" />} title="No hay archivos" description="Genera, edita o sube imágenes para verlas aquí." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="gallery-grid">
            {items.map((a) => (
              <div key={a.id} className="group relative overflow-hidden rounded-xl border border-border bg-surface" data-testid="gallery-item">
                <button onClick={() => (setOpen(a), setDesc(null))} className="block aspect-square w-full" aria-label={`Abrir ${a.title ?? "archivo"}`}>
                  <img src={a.thumbUrl} alt={a.title ?? ""} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
                </button>
                <button onClick={() => patch(a, { favorite: !a.favorite })} className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5" aria-label="Marcar favorito">
                  <Heart className={cn("h-4 w-4", a.favorite ? "fill-fuchsia-500 text-fuchsia-500" : "text-white")} />
                </button>
                <div className="absolute bottom-0 left-0 right-0 flex items-center gap-1 bg-gradient-to-t from-black/80 p-2 text-xs">
                  <Badge tone={a.kind === "VIDEO" ? "info" : "brand"}>{SOURCE_LABELS[a.source]}</Badge>
                </div>
              </div>
            ))}
          </div>
          {cursor && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={more}>
                Cargar más
              </Button>
            </div>
          )}
        </>
      )}

      <Modal open={!!open} onClose={() => setOpen(null)} title={open?.title ?? "Archivo"} wide>
        {open && (
          <div className="grid gap-5 md:grid-cols-[1fr_280px]">
            <div className="checker flex items-center justify-center overflow-hidden rounded-xl">
              {open.kind === "VIDEO" ? <video src={open.url} controls className="max-h-[65vh] w-full" /> : <img src={open.url} alt={open.title ?? ""} className="max-h-[65vh] object-contain" />}
            </div>
            <div className="space-y-4 text-sm">
              <div className="space-y-1 text-muted">
                <p>
                  {open.width}×{open.height} px · {formatBytes(open.sizeBytes)}
                  {open.durationSec ? ` · ${open.durationSec.toFixed(1)} s` : ""}
                </p>
                <p>{formatDate(open.createdAt)}</p>
                {open.provider && (
                  <p>
                    {open.provider}
                    {open.model ? ` · ${open.model}` : ""}
                  </p>
                )}
              </div>
              {open.prompt && <p className="rounded-lg bg-surface-2 p-3 text-xs leading-relaxed text-zinc-300">{open.prompt}</p>}
              <DownloadMenu asset={open} />
              <div>
                <label htmlFor="move-project" className="mb-1 flex items-center gap-1.5 text-xs text-muted">
                  <FolderInput className="h-3.5 w-3.5" /> Proyecto
                </label>
                <Select id="move-project" value={open.projectId ?? ""} onChange={(e) => patch(open, { projectId: e.target.value || null })}>
                  <option value="">Sin proyecto</option>
                  {projects.data?.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-wrap gap-2">
                {open.kind === "IMAGE" && (
                  <>
                    <Link href={`/studio/editor?asset=${open.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-600 px-3 text-sm font-medium text-white hover:bg-violet-500">
                      <Pencil className="h-4 w-4" /> Editar
                    </Link>
                    <Button size="md" variant="secondary" icon={<ScanEye className="h-4 w-4" />} onClick={() => describe(open)} loading={describing}>
                      Analizar
                    </Button>
                  </>
                )}
                <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => remove(open)}>
                  Eliminar
                </Button>
              </div>
              {desc && <Alert tone="info">{desc}</Alert>}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
