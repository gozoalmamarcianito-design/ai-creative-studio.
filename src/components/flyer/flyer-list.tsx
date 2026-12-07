"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LayoutTemplate, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, formatDate } from "@/lib/api-client";
import { useFetch } from "@/lib/hooks";
import { FLYER_TEMPLATES, type FlyerData } from "@/lib/flyer";
import { FlyerPreview } from "./flyer-preview";

interface FlyerRow {
  id: string;
  name: string;
  templateId: string;
  data: FlyerData;
  updatedAt: string;
}

export function FlyerList() {
  const router = useRouter();
  const toast = useToast();
  const { data, loading, reload } = useFetch<{ flyers: FlyerRow[] }>("/api/flyers");
  const [creating, setCreating] = useState<string | null>(null);

  async function create(templateId: string) {
    setCreating(templateId);
    try {
      const t = FLYER_TEMPLATES.find((x) => x.id === templateId)!;
      const r = await api.post<{ flyer: { id: string } }>("/api/flyers", { name: `Flyer ${t.name}`, templateId, data: t.defaults });
      router.push(`/studio/flyers/${r.flyer.id}`);
    } catch (e) {
      toast(errorMessage(e), "error");
      setCreating(null);
    }
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este flyer?")) return;
    try {
      await api.del(`/api/flyers/${id}`);
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-1 font-semibold">Elige una plantilla</h2>
        <p className="mb-4 text-sm text-muted">Todas son editables: textos, colores, tipografía, tamaño, fondo con IA y logotipo.</p>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6" data-testid="templates">
          {FLYER_TEMPLATES.map((t) => (
            <button key={t.id} onClick={() => create(t.id)} disabled={!!creating} className="group text-left" data-testid={`template-${t.id}`}>
              <div className="relative">
                <FlyerPreview templateId={t.id} data={{ ...t.defaults, size: "post" }} className="transition group-hover:ring-2 group-hover:ring-violet-500" />
                {creating === t.id && (
                  <div className="absolute inset-0 grid place-items-center rounded-xl bg-black/60">
                    <Spinner />
                  </div>
                )}
              </div>
              <p className="mt-2 text-sm font-medium">{t.name}</p>
              <p className="text-xs text-muted">{t.category}</p>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 font-semibold">Mis flyers</h2>
        {loading ? (
          <Spinner />
        ) : !data?.flyers.length ? (
          <EmptyState icon={<LayoutTemplate className="h-8 w-8" />} title="Aún no has creado flyers" description="Elige una plantilla para empezar." />
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            {data.flyers.map((f) => (
              <Card key={f.id} className="p-3">
                <Link href={`/studio/flyers/${f.id}`}>
                  <FlyerPreview templateId={f.templateId} data={f.data} />
                </Link>
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/studio/flyers/${f.id}`} className="block truncate text-sm font-medium hover:underline">
                      {f.name}
                    </Link>
                    <p className="text-xs text-muted">{formatDate(f.updatedAt)}</p>
                    <Badge className="mt-1">{FLYER_TEMPLATES.find((t) => t.id === f.templateId)?.name}</Badge>
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => remove(f.id)} aria-label="Eliminar flyer">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
