import { describe, expect, it } from "vitest";
import { STYLE_CATALOG, catalogStyles } from "../../prisma/styles-catalog";
import { styleSchema } from "@/server/validation";

describe("catálogo de estilos", () => {
  const styles = catalogStyles();
  it("tiene más de 400 estilos con identificadores únicos", () => {
    expect(styles.length).toBeGreaterThan(400);
    expect(new Set(styles.map((s) => s.slug)).size).toBe(styles.length);
  });
  it("incluye las categorías pedidas", () => {
    const cats = STYLE_CATALOG.map((c) => c.category);
    for (const c of ["Tatuajes", "Anime", "Manga", "Videojuegos", "Dibujos animados", "Diseño, flyers y logos"]) expect(cats).toContain(c);
  });
  it("cada estilo es válido para el panel de administración (se puede editar)", () => {
    for (const s of styles) {
      const r = styleSchema.safeParse(s);
      expect(r.success, `${s.slug}: ${r.success ? "" : r.error.message}`).toBe(true);
    }
  });
});
