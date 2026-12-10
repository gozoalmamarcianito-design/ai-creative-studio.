"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { Badge, Button, Card, Field, Input, Modal, Select, Spinner, Textarea, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage } from "@/lib/api-client";
import { useFetch } from "@/lib/hooks";
import type { StyleDTO } from "@/lib/types";

const EMPTY: Omit<StyleDTO, "id"> = { slug: "", name: "", category: "Personalizado", description: "", promptSuffix: "", negativePrompt: "", accentColor: "#8b5cf6", isActive: true, sortOrder: 100 };

export function StylesManager({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const { data, loading, reload } = useFetch<{ styles: StyleDTO[] }>(canManage ? "/api/styles?all=1" : "/api/styles");
  const [editing, setEditing] = useState<(Omit<StyleDTO, "id"> & { id?: string }) | null>(null);
  const [saving, setSaving] = useState(false);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const all = data?.styles ?? [];
  const allCategories = [...new Set(all.map((s) => s.category))];
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = norm(query.trim());
  const styles = all.filter((s) => (!category || s.category === category) && (!q || norm(`${s.name} ${s.category} ${s.promptSuffix}`).includes(q)));
  const categories = [...new Set(styles.map((s) => s.category))];

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const { id, ...body } = editing;
      const payload = { ...body, negativePrompt: body.negativePrompt || null };
      if (id) await api.patch(`/api/styles/${id}`, payload);
      else await api.post("/api/styles", payload);
      toast("Estilo guardado", "success");
      setEditing(null);
      reload();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function remove(s: StyleDTO) {
    if (!confirm(`¿Eliminar el estilo «${s.name}»?`)) return;
    try {
      await api.del(`/api/styles/${s.id}`);
      reload();
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  if (loading) return <Spinner />;
  return (
    <div className="space-y-8">
      {canManage && (
        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ ...EMPTY })}>
          Nuevo estilo
        </Button>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Buscar entre ${all.length} estilos…`} aria-label="Buscar estilos" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filtrar por categoría">
          <option value="">Todas las categorías</option>
          {allCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>
      {!styles.length && <p className="text-sm text-muted">Ningún estilo coincide con la búsqueda.</p>}
      {categories.map((cat) => (
        <section key={cat}>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">{cat}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {styles
              .filter((s) => s.category === cat)
              .map((s) => (
                <Card key={s.id} className="flex flex-col p-0" data-testid="style-card">
                  <div className="h-20 rounded-t-2xl" style={{ background: `linear-gradient(135deg, ${s.accentColor}, ${s.accentColor}33 70%, transparent)` }} />
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{s.name}</p>
                      {!s.isActive && <Badge tone="warning">Inactivo</Badge>}
                    </div>
                    <p className="mt-1 flex-1 text-sm text-muted">{s.description}</p>
                    <p className="mt-2 line-clamp-2 text-xs italic text-zinc-500">{s.promptSuffix}</p>
                    <div className="mt-4 flex items-center gap-2">
                      <Link href={`/studio/generate?style=${s.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-medium text-white hover:bg-violet-500">
                        <Sparkles className="h-3.5 w-3.5" /> Usar
                      </Link>
                      {canManage && (
                        <>
                          <Button size="icon" variant="ghost" onClick={() => setEditing({ ...s })} aria-label="Editar estilo">
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => remove(s)} aria-label="Eliminar estilo">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
          </div>
        </section>
      ))}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Editar estilo" : "Nuevo estilo"}>
        {editing && (
          <form onSubmit={save} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nombre" htmlFor="st-name">
                <Input id="st-name" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </Field>
              <Field label="Identificador" htmlFor="st-slug" hint="a-z, 0-9, -">
                <Input id="st-slug" required pattern="[a-z0-9-]+" value={editing.slug} onChange={(e) => setEditing({ ...editing, slug: e.target.value.toLowerCase() })} />
              </Field>
            </div>
            <div className="grid grid-cols-[1fr_80px] gap-3">
              <Field label="Categoría" htmlFor="st-cat">
                <Input id="st-cat" required value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
              </Field>
              <Field label="Color" htmlFor="st-color">
                <input id="st-color" type="color" value={editing.accentColor} onChange={(e) => setEditing({ ...editing, accentColor: e.target.value })} className="h-10 w-full rounded-xl border border-border bg-transparent" />
              </Field>
            </div>
            <Field label="Descripción" htmlFor="st-desc">
              <Input id="st-desc" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
            </Field>
            <Field label="Texto añadido al prompt" htmlFor="st-suffix">
              <Textarea id="st-suffix" required rows={3} value={editing.promptSuffix} onChange={(e) => setEditing({ ...editing, promptSuffix: e.target.value })} />
            </Field>
            <Field label="Prompt negativo" htmlFor="st-neg">
              <Input id="st-neg" value={editing.negativePrompt ?? ""} onChange={(e) => setEditing({ ...editing, negativePrompt: e.target.value })} />
            </Field>
            <Toggle label="Activo" checked={editing.isActive} onChange={(v) => setEditing({ ...editing, isActive: v })} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" loading={saving}>
                Guardar
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
