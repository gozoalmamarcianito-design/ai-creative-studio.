"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input, Select, cn } from "@/components/ui";
import { useStyles } from "@/lib/hooks";
import type { StyleDTO } from "@/lib/types";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Selector de estilos con buscador y filtro por categoría (pensado para cientos de estilos). */
export function StylePicker({ value, onChange, id = "style" }: { value: string | null; onChange: (id: string | null, style: StyleDTO | null) => void; id?: string }) {
  const { data } = useStyles();
  const styles = useMemo(() => data?.styles ?? [], [data]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = useMemo(() => [...new Set(styles.map((s) => s.category))], [styles]);
  const selected = styles.find((s) => s.id === value) ?? null;

  const filtered = useMemo(() => {
    const q = norm(query.trim());
    return styles.filter(
      (s) => (!category || s.category === category) && (!q || norm(`${s.name} ${s.category} ${s.description} ${s.promptSuffix}`).includes(q)),
    );
  }, [styles, query, category]);

  return (
    <div className="space-y-2" data-testid="style-picker">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted">Estilo:</span>
        {selected ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500 bg-violet-600/20 px-3 py-1 text-white">
            <span className="h-2 w-2 rounded-full" style={{ background: selected.accentColor }} />
            {selected.name}
            <span className="text-zinc-400">· {selected.category}</span>
            <button type="button" onClick={() => onChange(null, null)} aria-label="Quitar estilo" className="ml-1 text-zinc-400 hover:text-white">
              <X className="h-3 w-3" />
            </button>
          </span>
        ) : (
          <span className="text-zinc-400">ninguno</span>
        )}
        <span className="ml-auto text-muted">{styles.length} estilos</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <Input
            id={`${id}-search`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar estilo: tatuaje, anime, pixel, acuarela…"
            className="pl-8"
            aria-label="Buscar estilo"
          />
        </div>
        <Select id={`${id}-cat`} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoría de estilo">
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c} ({styles.filter((s) => s.category === c).length})
            </option>
          ))}
        </Select>
      </div>
      <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-lg border border-border p-2">
        <button
          type="button"
          onClick={() => onChange(null, null)}
          className={cn("rounded-full border px-3 py-1 text-xs transition", !value ? "border-violet-500 bg-violet-600/20 text-white" : "border-border text-zinc-400 hover:text-white")}
        >
          Sin estilo
        </button>
        {filtered.map((s) => (
          <button
            key={s.id}
            type="button"
            title={s.description}
            onClick={() => onChange(s.id, s)}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition",
              value === s.id ? "border-violet-500 bg-violet-600/20 text-white" : "border-border text-zinc-400 hover:text-white",
            )}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: s.accentColor }} />
            {s.name}
          </button>
        ))}
        {!filtered.length && <p className="px-1 py-1 text-xs text-muted">Ningún estilo coincide con la búsqueda.</p>}
      </div>
    </div>
  );
}
