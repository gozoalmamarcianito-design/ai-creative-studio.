import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { sniffMime, sanitizeImage, assertVideo } from "@/server/files/validate";
import { redact, redactString } from "@/server/logger";
import { can } from "@/lib/roles";
import { passwordSchema } from "@/server/auth/password";
import { signAssetUrl, verifyAssetSignature } from "@/server/crypto";

describe("validación de archivos", () => {
  it("detecta tipos por firma binaria, no por extensión", async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#f00" } }).png().toBuffer();
    const jpg = await sharp(png).jpeg().toBuffer();
    expect(sniffMime(png)).toBe("image/png");
    expect(sniffMime(jpg)).toBe("image/jpeg");
    expect(sniffMime(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBeNull();
    expect(sniffMime(Buffer.from("MZ\x90\x00executable"))).toBeNull();
  });
  it("rechaza imágenes demasiado grandes o falsas y re-codifica las válidas", async () => {
    const png = await sharp({ create: { width: 64, height: 32, channels: 4, background: "#0f0" } }).png().toBuffer();
    const ok = await sanitizeImage(png, 1024 * 1024);
    expect(ok.width).toBe(64);
    expect(ok.height).toBe(32);
    await expect(sanitizeImage(png, 10)).rejects.toThrow();
    await expect(sanitizeImage(Buffer.from("not an image at all"), 1024)).rejects.toThrow();
  });
  it("rechaza videos que no son MP4/WebM/MOV", () => {
    expect(() => assertVideo(Buffer.from("hello world, not a video"), 1024)).toThrow();
  });
});

describe("registros sin datos sensibles", () => {
  it("oculta claves, tokens y correos", () => {
    const s = redactString("key sk-abcdefghijklmnop token r8_abcdefghijklmno Bearer abc.def user maria.lopez@example.com");
    expect(s).not.toContain("abcdefghijklmnop");
    expect(s).not.toContain("r8_abcdefghijklmno");
    expect(s).not.toContain("Bearer abc.def");
    expect(s).not.toContain("maria.lopez@");
    expect(s).toContain("m***@example.com");
  });
  it("oculta campos sensibles por nombre", () => {
    const r = redact({ password: "x", apiKey: "y", nested: { sessionToken: "z", ok: 1 } }) as Record<string, any>;
    expect(r.password).toBe("[REDACTED]");
    expect(r.apiKey).toBe("[REDACTED]");
    expect(r.nested.sessionToken).toBe("[REDACTED]");
    expect(r.nested.ok).toBe(1);
  });
});

describe("roles y permisos", () => {
  it("sólo los administradores acceden al panel", () => {
    expect(can("ADMIN", "admin.access")).toBe(true);
    expect(can("EDITOR", "admin.access")).toBe(false);
    expect(can("USER", "admin.access")).toBe(false);
    expect(can(null, "studio.use")).toBe(false);
  });
  it("los editores gestionan estilos, los usuarios no", () => {
    expect(can("EDITOR", "styles.manage")).toBe(true);
    expect(can("USER", "styles.manage")).toBe(false);
    expect(can("USER", "studio.use")).toBe(true);
  });
});

describe("contraseñas y URLs firmadas", () => {
  it("exige contraseñas robustas", () => {
    expect(passwordSchema.safeParse("corta").success).toBe(false);
    expect(passwordSchema.safeParse("todominusculas123").success).toBe(false);
    expect(passwordSchema.safeParse("Clave12345Segura").success).toBe(true);
  });
  it("valida firmas y caducidad de enlaces de archivos", () => {
    const url = new URL(signAssetUrl("asset123", 60), "http://x");
    const exp = url.searchParams.get("exp");
    const sig = url.searchParams.get("sig");
    expect(verifyAssetSignature("asset123", exp, sig)).toBe(true);
    expect(verifyAssetSignature("otro", exp, sig)).toBe(false);
    expect(verifyAssetSignature("asset123", String(Number(exp) + 10), sig)).toBe(false);
    const expired = new URL(signAssetUrl("asset123", -10), "http://x");
    expect(verifyAssetSignature("asset123", expired.searchParams.get("exp"), expired.searchParams.get("sig"))).toBe(false);
  });
});
