import { z } from "zod";
import { db } from "./db";

/** Ajustes del sistema editables por el administrador (persistidos en BD). */
export const settingsSchema = z.object({
  quotaUser: z.number().int().min(0).max(100000),
  quotaEditor: z.number().int().min(0).max(100000),
  quotaAdmin: z.number().int().min(0).max(100000),
  generationsPerMinute: z.number().int().min(1).max(1000),
  maxUploadMb: z.number().int().min(1).max(100),
  allowRegistration: z.boolean(),
  disabledProviders: z.array(z.string()),
  defaultProviders: z.object({
    imageGenerate: z.string().nullable(),
    imageEdit: z.string().nullable(),
    video: z.string().nullable(),
    text: z.string().nullable(),
  }),
});

export type SystemSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: SystemSettings = {
  quotaUser: 50, // generaciones de IA por día; 0 = ilimitado
  quotaEditor: 200,
  quotaAdmin: 0,
  generationsPerMinute: 10,
  maxUploadMb: 15,
  allowRegistration: true,
  disabledProviders: [],
  defaultProviders: { imageGenerate: null, imageEdit: null, video: null, text: null },
};

const KEY = "system";
let cache: { value: SystemSettings; at: number } | null = null;

export async function getSettings(): Promise<SystemSettings> {
  if (cache && Date.now() - cache.at < 10_000) return cache.value;
  const row = await db.systemSetting.findUnique({ where: { key: KEY } });
  const merged = { ...DEFAULT_SETTINGS, ...((row?.value as object) ?? {}) };
  const parsed = settingsSchema.safeParse(merged);
  const value = parsed.success ? parsed.data : DEFAULT_SETTINGS;
  cache = { value, at: Date.now() };
  return value;
}

export async function updateSettings(patch: Partial<SystemSettings>): Promise<SystemSettings> {
  const current = await getSettings();
  const next = settingsSchema.parse({ ...current, ...patch });
  await db.systemSetting.upsert({ where: { key: KEY }, create: { key: KEY, value: next }, update: { value: next } });
  cache = { value: next, at: Date.now() };
  return next;
}
