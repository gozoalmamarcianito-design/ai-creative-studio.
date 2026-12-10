/**
 * Datos iniciales: administrador y estilos artísticos.
 * Ejecutar con: npm run db:seed (idempotente).
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { catalogStyles } from "./styles-catalog";

const db = new PrismaClient();

const STYLES = [
  ["photorealistic", "Fotorrealista", "Fotografía", "Fotografía profesional, nítida y natural.", "photorealistic, professional photography, 85mm lens, natural lighting, high detail, sharp focus", "cartoon, illustration, painting, blurry", "#0ea5e9"],
  ["cinematic", "Cinematográfico", "Fotografía", "Fotograma de película con iluminación dramática.", "cinematic film still, dramatic lighting, anamorphic lens, shallow depth of field, color graded, 35mm film grain", "flat lighting, amateur", "#f59e0b"],
  ["product", "Producto de estudio", "Fotografía", "Producto en estudio, fondo limpio, ideal para e-commerce.", "studio product photography, clean seamless background, soft box lighting, commercial, high-end advertising", "clutter, text, watermark", "#10b981"],
  ["anime", "Anime", "Ilustración", "Estilo anime japonés con colores vivos.", "anime style, cel shading, vibrant colors, detailed background, studio quality key visual", "photorealistic, 3d render", "#ec4899"],
  ["watercolor", "Acuarela", "Pintura", "Pintura en acuarela suave y artesanal.", "watercolor painting, soft washes, paper texture, delicate brush strokes, artistic", "photo, 3d, harsh lines", "#38bdf8"],
  ["oil-painting", "Óleo clásico", "Pintura", "Pintura al óleo con pinceladas visibles.", "classical oil painting, visible brush strokes, rich textures, chiaroscuro, museum masterpiece", "photo, digital art", "#b45309"],
  ["3d-render", "Render 3D", "3D", "Render 3D pulido tipo animación.", "3d render, octane render, soft global illumination, smooth materials, pixar style, high detail", "2d, flat, sketch", "#8b5cf6"],
  ["isometric", "Isométrico", "3D", "Escena isométrica en miniatura.", "isometric 3d illustration, miniature diorama, tilt-shift, clean shapes, soft colors", "perspective distortion, photo", "#6366f1"],
  ["pixel-art", "Pixel art", "Ilustración", "Gráficos retro de 16 bits.", "pixel art, 16-bit retro game style, limited palette, crisp pixels", "blurry, smooth gradients, photo", "#22c55e"],
  ["cyberpunk", "Cyberpunk", "Ilustración", "Futuro neón, noche y lluvia.", "cyberpunk, neon lights, rainy night city, futuristic, high contrast, blade runner atmosphere", "daylight, rustic", "#d946ef"],
  ["minimalist", "Minimalista", "Diseño", "Composición limpia con mucho espacio negativo.", "minimalist design, clean composition, negative space, flat colors, modern, elegant", "clutter, busy, detailed texture", "#64748b"],
  ["vintage-poster", "Póster vintage", "Diseño", "Cartel retro de mediados de siglo.", "vintage travel poster, mid-century illustration, limited color palette, screen print texture", "photo, modern 3d", "#ef4444"],
  ["comic", "Cómic", "Ilustración", "Viñeta de cómic con tinta y tramas.", "comic book art, bold ink outlines, halftone dots, dynamic composition, vivid colors", "photo, realistic", "#facc15"],
  ["fantasy", "Fantasía épica", "Ilustración", "Arte conceptual de fantasía.", "epic fantasy concept art, magical atmosphere, volumetric light, highly detailed, matte painting", "modern, mundane", "#14b8a6"],
  ["line-art", "Dibujo a línea", "Ilustración", "Ilustración a tinta en blanco y negro.", "clean line art, black ink on white, elegant contours, minimal shading", "color, photo, shading", "#111827"],
  ["low-poly", "Low poly", "3D", "Geometría facetada y colores planos.", "low poly 3d art, faceted geometry, flat shading, vibrant gradient colors", "high poly, realistic", "#f97316"],
] as const;

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 10) throw new Error("Define SEED_ADMIN_PASSWORD (mínimo 10 caracteres) en .env");

  const existing = await db.user.findUnique({ where: { email } });
  if (!existing) {
    await db.user.create({ data: { email, name: "Administrador", passwordHash: await bcrypt.hash(password, 12), role: "ADMIN" } });
    console.log(`✔ Administrador creado: ${email}`);
  } else {
    console.log(`• El administrador ${email} ya existe (sin cambios)`);
  }

  // Inserta sólo los estilos que faltan (no pisa los que el administrador haya editado).
  const base = STYLES.map(([slug, name, category, description, promptSuffix, negativePrompt, accentColor], i) => ({ slug, name, category, description, promptSuffix, negativePrompt, accentColor, sortOrder: i }));
  const all = [...base, ...catalogStyles(100)];
  const { count } = await db.stylePreset.createMany({ data: all, skipDuplicates: true });
  if (count) console.log(`✔ ${count} estilos nuevos añadidos`);
  console.log(`✔ ${all.length} estilos artísticos disponibles`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
