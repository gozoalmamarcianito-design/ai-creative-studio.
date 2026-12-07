import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: { default: "AI Creative Studio", template: "%s · AI Creative Studio" },
  description: "Genera imágenes, edita fotos, diseña flyers y crea videos con inteligencia artificial.",
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = { themeColor: "#07070c", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen font-sans">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
