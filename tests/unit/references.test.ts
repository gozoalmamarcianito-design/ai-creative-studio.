import { describe, expect, it } from "vitest";
import { summarize, withReferences } from "@/server/ai/references";

describe("imágenes de referencia", () => {
  it("une las ideas sin repetir y respeta el largo", () => {
    expect(summarize(["watercolor, pastel colors, soft light", "Watercolor, castle, soft light."])).toBe("watercolor, pastel colors, soft light, castle");
    expect(summarize(["a".repeat(50), "b".repeat(50)], 60)).toBe("a".repeat(50));
  });
  it("añade las ideas al prompt sin pasar el máximo", () => {
    expect(withReferences("un gato", "", 100)).toBe("un gato");
    expect(withReferences("un gato", "watercolor", 4000)).toBe("un gato. Inspired by the reference images: watercolor");
    expect(withReferences("x".repeat(50), "y".repeat(100), 80)).toHaveLength(80);
  });
});
