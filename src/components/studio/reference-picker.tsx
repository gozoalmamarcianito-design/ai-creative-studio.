"use client";

import { useRef, useState } from "react";
import { Images, Upload, X } from "lucide-react";
import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/api-client";
import type { AssetDTO } from "@/lib/types";
import { AssetPicker, uploadImage } from "./shared";

export const MAX_REFERENCES = 20;

/**
 * Imágenes de referencia (hasta 20): la IA de visión las analiza y suma sus ideas
 * (estilo, colores, composición…) al prompt.
 */
export function ReferencePicker({ value, onChange, hasVision = true }: { value: AssetDTO[]; onChange: (v: AssetDTO[]) => void; hasVision?: boolean }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [picker, setPicker] = useState(false);
  const [uploading, setUploading] = useState(0);
  const add = (list: AssetDTO[]) => {
    const merged = [...value];
    for (const a of list) if (!merged.some((m) => m.id === a.id)) merged.push(a);
    if (merged.length > MAX_REFERENCES) toast(`Máximo ${MAX_REFERENCES} imágenes de referencia`, "info");
    onChange(merged.slice(0, MAX_REFERENCES));
  };

  async function upload(files: File[]) {
    const room = MAX_REFERENCES - value.length;
    if (files.length > room) toast(`Sólo se agregan ${Math.max(0, room)} (máximo ${MAX_REFERENCES})`, "info");
    const list = files.slice(0, Math.max(0, room));
    setUploading(list.length);
    const done: AssetDTO[] = [];
    for (const f of list) {
      try {
        done.push(await uploadImage(f));
      } catch (e) {
        toast(`${f.name}: ${errorMessage(e)}`, "error");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (done.length) add(done);
  }

  return (
    <div className="space-y-2 rounded-xl border border-border p-3" data-testid="reference-picker">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-zinc-200">
          Imágenes de referencia <span className="text-muted">({value.length}/{MAX_REFERENCES})</span>
        </p>
        {value.length > 0 && (
          <button type="button" className="text-xs text-zinc-400 underline hover:text-white" onClick={() => onChange([])}>
            Quitar todas
          </button>
        )}
      </div>
      <p className="text-xs text-muted">La IA mira estas imágenes y toma ideas de su estilo, colores y composición.</p>
      {!hasVision && <p className="text-xs text-amber-200">Para usar referencias configura un proveedor de texto y visión (por ejemplo Cloudflare).</p>}
      {value.length > 0 && (
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-6">
          {value.map((a) => (
            <div key={a.id} className="group relative aspect-square overflow-hidden rounded-lg border border-border">
              <img src={a.thumbUrl} alt={a.title ?? "Referencia"} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(value.filter((v) => v.id !== a.id))}
                aria-label="Quitar referencia"
                className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          data-testid="reference-upload"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void upload(files);
          }}
        />
        <Button size="sm" variant="secondary" type="button" icon={<Upload className="h-4 w-4" />} loading={uploading > 0} disabled={value.length >= MAX_REFERENCES} onClick={() => input.current?.click()}>
          Subir imágenes
        </Button>
        <Button size="sm" variant="secondary" type="button" icon={<Images className="h-4 w-4" />} disabled={value.length >= MAX_REFERENCES} onClick={() => setPicker(true)}>
          Elegir de la galería
        </Button>
      </div>
      <AssetPicker open={picker} multiple onClose={() => setPicker(false)} onPick={(a) => add(a)} title="Elegir imágenes de referencia" />
    </div>
  );
}
