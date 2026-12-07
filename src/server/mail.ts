import nodemailer from "nodemailer";
import { env, isProd } from "./env";
import { logger } from "./logger";

export function mailConfigured() {
  return !!env().SMTP_HOST;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendPasswordResetEmail(to: string, name: string, link: string) {
  const e = env();
  if (!mailConfigured()) {
    if (isProd()) {
      logger.error("SMTP no configurado: no se puede enviar el correo de recuperación");
      return;
    }
    // Sólo en desarrollo: se muestra el enlace en la consola del servidor.
    console.log(`\n[DEV] Enlace de recuperación de contraseña: ${link}\n`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_PORT === 465,
    auth: e.SMTP_USER ? { user: e.SMTP_USER, pass: e.SMTP_PASSWORD } : undefined,
  });
  await transport.sendMail({
    from: e.SMTP_FROM,
    to,
    subject: "Restablece tu contraseña — AI Creative Studio",
    text: `Hola ${name},\n\nPara restablecer tu contraseña abre este enlace (válido 1 hora):\n${link}\n\nSi no lo solicitaste, ignora este correo.`,
    html: `<p>Hola ${escapeHtml(name)},</p><p>Para restablecer tu contraseña haz clic en el siguiente enlace (válido durante 1 hora):</p><p><a href="${escapeHtml(link)}">Restablecer contraseña</a></p><p>Si no lo solicitaste, ignora este correo.</p>`,
  });
}
