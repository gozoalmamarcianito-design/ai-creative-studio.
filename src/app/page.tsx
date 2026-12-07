import Link from "next/link";
import { Sparkles, ImagePlus, Wand2, LayoutTemplate, Film, Palette, FolderKanban, ShieldCheck, ArrowRight } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { Logo } from "@/components/layout/logo";

const FEATURES = [
  { icon: ImagePlus, title: "Generador de imágenes", text: "Describe lo que imaginas y obtén imágenes con OpenAI, Stability AI o FLUX. Mejora tus prompts con Claude." },
  { icon: Wand2, title: "Editor con IA", text: "Recorta, ajusta, añade texto y usa IA para quitar fondos, rellenar zonas, escalar o transformar el estilo." },
  { icon: LayoutTemplate, title: "Flyers profesionales", text: "Plantillas listas para redes e impresión, textos redactados por IA y fondos generados. Exporta a PNG o PDF." },
  { icon: Film, title: "Videos", text: "Texto→video e imagen→video con Replicate o Luma, y presentaciones animadas a partir de tus imágenes." },
  { icon: Palette, title: "Estilos artísticos", text: "16 estilos listos (cinematográfico, anime, acuarela, 3D…) y la posibilidad de crear los tuyos." },
  { icon: FolderKanban, title: "Galería y proyectos", text: "Todo tu trabajo organizado, privado y descargable en PNG, JPG o WEBP." },
];

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <main className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link href="/studio" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">
              Ir al estudio
            </Link>
          ) : (
            <>
              <Link href="/login" className="rounded-xl px-4 py-2 text-sm text-zinc-300 hover:text-white">
                Iniciar sesión
              </Link>
              <Link href="/register" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">
                Crear cuenta
              </Link>
            </>
          )}
        </nav>
      </header>

      <section className="relative mx-auto max-w-4xl px-5 pb-16 pt-14 text-center sm:pt-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-200">
          <Sparkles className="h-3.5 w-3.5" /> Estudio creativo impulsado por IA
        </span>
        <h1 className="mt-6 text-4xl font-bold tracking-tight text-white sm:text-6xl">
          Crea imágenes, flyers y videos <span className="text-gradient">en minutos</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-muted">
          AI Creative Studio reúne los mejores modelos de inteligencia artificial en un solo lugar: genera, edita, diseña y anima tus ideas.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href={user ? "/studio/generate" : "/register"} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3 font-medium text-white shadow-lg shadow-violet-900/40">
            Empezar gratis <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href={user ? "/studio" : "/login"} className="inline-flex items-center justify-center rounded-xl border border-border px-6 py-3 font-medium text-zinc-200 hover:bg-surface-2">
            {user ? "Abrir mi estudio" : "Ya tengo cuenta"}
          </Link>
        </div>
      </section>

      <section className="relative mx-auto grid max-w-6xl gap-4 px-5 pb-20 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <div key={f.title} className="rounded-2xl border border-border bg-surface/70 p-6 backdrop-blur transition hover:border-violet-500/40">
            <f.icon className="h-6 w-6 text-violet-400" />
            <h3 className="mt-4 font-semibold text-white">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{f.text}</p>
          </div>
        ))}
      </section>

      <footer className="relative border-t border-border py-8 text-center text-sm text-muted">
        <p className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4" /> Tus archivos son privados. Las claves de IA nunca salen del servidor.
        </p>
      </footer>
    </main>
  );
}
