"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowLeft, FolderKanban, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, Field, Input, Modal, Spinner, Textarea } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, formatDate } from "@/lib/api-client";
import { useFetch, useProjects } from "@/lib/hooks";
import type { ProjectDTO } from "@/lib/types";
import type { FlyerData } from "@/lib/flyer";
import { Gallery } from "./gallery";
import { FlyerPreview } from "@/components/flyer/flyer-preview";

function ProjectForm({ initial, onSaved, onCancel }: { initial?: ProjectDTO; onSaved: (p: ProjectDTO) => void; onCancel: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [saving, setSaving] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const r = initial
        ? await api.patch<{ project: ProjectDTO }>(`/api/projects/${initial.id}`, { name, description })
        : await api.post<{ project: ProjectDTO }>("/api/projects", { name, description });
      onSaved(r.project);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Nombre" htmlFor="p-name">
        <Input id="p-name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Descripción" htmlFor="p-desc">
        <Textarea id="p-desc" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" loading={saving}>
          Guardar
        </Button>
      </div>
    </form>
  );
}

export function ProjectsList() {
  const router = useRouter();
  const { data, loading } = useProjects();
  const [creating, setCreating] = useState(false);
  return (
    <div className="space-y-5">
      <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
        Nuevo proyecto
      </Button>
      {loading ? (
        <Spinner />
      ) : !data?.projects.length ? (
        <EmptyState icon={<FolderKanban className="h-8 w-8" />} title="Sin proyectos" description="Crea un proyecto para organizar tus creaciones." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.projects.map((p) => (
            <Link key={p.id} href={`/studio/projects/${p.id}`} className="group rounded-2xl border border-border bg-surface p-4 transition hover:border-violet-500/50" data-testid="project-card">
              <div className="grid aspect-[2/1] grid-cols-4 gap-1 overflow-hidden rounded-xl bg-surface-2">
                {(p.previews ?? []).map((src) => (
                  <img key={src} src={src} alt="" className="h-full w-full object-cover" />
                ))}
              </div>
              <p className="mt-3 font-medium">{p.name}</p>
              {p.description && <p className="line-clamp-1 text-sm text-muted">{p.description}</p>}
              <p className="mt-1 text-xs text-muted">
                {p.assetCount} archivos · {p.flyerCount} flyers · {formatDate(p.updatedAt)}
              </p>
            </Link>
          ))}
        </div>
      )}
      <Modal open={creating} onClose={() => setCreating(false)} title="Nuevo proyecto">
        <ProjectForm onCancel={() => setCreating(false)} onSaved={(p) => router.push(`/studio/projects/${p.id}`)} />
      </Modal>
    </div>
  );
}

export function ProjectDetail({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const { data, loading, setData } = useFetch<{ project: ProjectDTO; flyers: { id: string; name: string; templateId: string; data: FlyerData }[] }>(`/api/projects/${id}`);
  const [editing, setEditing] = useState(false);

  async function remove() {
    if (!confirm("¿Eliminar el proyecto? Sus archivos se conservarán en la galería.")) return;
    try {
      await api.del(`/api/projects/${id}`);
      router.push("/studio/projects");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  if (loading || !data) return <Spinner />;
  return (
    <div className="space-y-6">
      <Link href="/studio/projects" className="inline-flex items-center gap-1 text-sm text-muted hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Proyectos
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="project-name">{data.project.name}</h1>
          {data.project.description && <p className="mt-1 text-sm text-muted">{data.project.description}</p>}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
            Editar
          </Button>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>
            Eliminar
          </Button>
        </div>
      </div>
      {data.flyers.length > 0 && (
        <Card>
          <h2 className="mb-3 font-semibold">Flyers</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {data.flyers.map((f) => (
              <Link key={f.id} href={`/studio/flyers/${f.id}`}>
                <FlyerPreview templateId={f.templateId} data={f.data} />
                <p className="mt-1 truncate text-xs">{f.name}</p>
              </Link>
            ))}
          </div>
        </Card>
      )}
      <Gallery projectId={id} />
      <Modal open={editing} onClose={() => setEditing(false)} title="Editar proyecto">
        <ProjectForm
          initial={data.project}
          onCancel={() => setEditing(false)}
          onSaved={(p) => {
            setData({ ...data, project: p });
            setEditing(false);
          }}
        />
      </Modal>
    </div>
  );
}
