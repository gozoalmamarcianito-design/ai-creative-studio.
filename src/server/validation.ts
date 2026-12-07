import { z } from "zod";
import { passwordSchema } from "./auth/password";

export const emailSchema = z.string().trim().toLowerCase().email("Correo electrónico inválido").max(200);
export const nameSchema = z.string().trim().min(2, "El nombre es demasiado corto").max(80);
export const idSchema = z.string().min(1).max(50).regex(/^[a-zA-Z0-9_-]+$/, "ID inválido");

export const registerSchema = z.object({ name: nameSchema, email: emailSchema, password: passwordSchema });
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(200) });
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password: passwordSchema });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: passwordSchema });
export const profileSchema = z.object({ name: nameSchema });

export const projectSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(100),
  description: z.string().trim().max(1000).nullish(),
});

export const assetPatchSchema = z.object({
  title: z.string().trim().max(200).nullish(),
  favorite: z.boolean().optional(),
  projectId: idSchema.nullish(),
});

export const styleSchema = z.object({
  slug: z.string().trim().toLowerCase().min(2).max(40).regex(/^[a-z0-9-]+$/, "Sólo minúsculas, números y guiones"),
  name: z.string().trim().min(2).max(60),
  category: z.string().trim().min(2).max(40),
  description: z.string().trim().max(300),
  promptSuffix: z.string().trim().min(3).max(1000),
  negativePrompt: z.string().trim().max(1000).nullish(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#8b5cf6"),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(100),
});

import { flyerDataSchema, FLYER_TEMPLATES } from "@/lib/flyer";
export const flyerBodySchema = z.object({
  name: z.string().trim().min(1, "Ponle un nombre").max(100),
  templateId: z.string().refine((id) => FLYER_TEMPLATES.some((t) => t.id === id), "Plantilla no válida"),
  data: flyerDataSchema,
  projectId: z.string().max(50).nullish(),
});
