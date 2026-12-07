import bcrypt from "bcryptjs";
import { z } from "zod";

const COST = 12;

export const passwordSchema = z
  .string()
  .min(10, "La contraseña debe tener al menos 10 caracteres")
  .max(128, "La contraseña es demasiado larga")
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), "Debe incluir mayúsculas, minúsculas y números");

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

let dummy: string | null = null;
/** Compara contra un hash ficticio para igualar tiempos cuando el usuario no existe (evita enumeración). */
export async function dummyVerify(plain: string): Promise<false> {
  dummy ??= await bcrypt.hash("dummy-password-for-timing", COST);
  await bcrypt.compare(plain, dummy);
  return false;
}
