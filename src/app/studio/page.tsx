import Link from "next/link";
import { ImagePlus, Wand2, LayoutTemplate, Film, Images, Sparkles, AlertTriangle } from "lucide-react";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth/session";
import { dailyLimitFor, usageToday } from "@/server/quota";
import { listProviders } from "@/server/ai/registry";
import { Card, PageHeader } from "@/components/ui";
import { formatBytes } from "@/lib/format";

export const metadata = { title: "Inicio" };

const ACTIONS = [
  { href: "/studio/generate", icon: ImagePlus, title: "Generar imagen", text: "De texto a imagen con estilos" },
  { href: "/studio/editor", icon: Wand2, title: "Editar imagen", text: "Ajustes, texto y edición con IA" },
  { href: "/studio/flyers", icon: LayoutTemplate, title: "Crear flyer", text: "Plantillas y textos con IA" },
  { href: "/studio/videos", icon: Film, title: "Crear video", text: "IA o presentación de imágenes" },
];

export default async function Dashboard() {
  const user = (await getCurrentUser())!;
  const [used, limit, recent, totals, storage, providers] = await Promise.all([
    usageToday(user.id),
    dailyLimitFor(user),
    db.asset.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.asset.groupBy({ by: ["kind"], where: { userId: user.id }, _count: true }),
    db.asset.aggregate({ where: { userId: user.id }, _sum: { sizeBytes: true } }),
    listProviders(),
  ]);
  const aiAvailable = providers.filter((p) => p.available && p.id !== "local");
  const images = totals.find((t) => t.kind === "IMAGE")?._count ?? 0;
  const videos = totals.find((t) => t.kind === "VIDEO")?._count ?? 0;

  return (
    <div>
      <PageHeader title={`Hola, ${user.name.split(" ")[0]}`} description="¿Qué quieres crear hoy?" icon={<Sparkles className="h-5 w-5" />} />

      {aiAvailable.length === 0 && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100" data-testid="no-providers-warning">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Ningún proveedor de IA está configurado todavía</p>
            <p className="mt-1 opacity-90">
              El editor clásico, los flyers y las presentaciones en video funcionan ya. Para generar con IA, {user.role === "ADMIN" ? "añade las claves API en el archivo .env del servidor (consulta Administración → Proveedores)." : "pide al administrador que configure las claves API."}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {ACTIONS.map((a) => (
          <Link key={a.href} href={a.href} className="group rounded-2xl border border-border bg-surface p-5 transition hover:-translate-y-0.5 hover:border-violet-500/50">
            <div className="mb-4 inline-flex rounded-xl bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 p-2.5 text-violet-200">
              <a.icon className="h-5 w-5" />
            </div>
            <p className="font-medium text-white">{a.title}</p>
            <p className="mt-1 text-sm text-muted">{a.text}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-4">
        <Card>
          <p className="text-sm text-muted">Generaciones hoy</p>
          <p className="mt-2 text-2xl font-semibold" data-testid="usage-today">
            {used}
            <span className="text-base text-muted"> / {limit === 0 ? "∞" : limit}</span>
          </p>
          {limit > 0 && (
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-800">
              <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
            </div>
          )}
        </Card>
        <Card>
          <p className="text-sm text-muted">Imágenes</p>
          <p className="mt-2 text-2xl font-semibold">{images}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted">Videos</p>
          <p className="mt-2 text-2xl font-semibold">{videos}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted">Almacenamiento</p>
          <p className="mt-2 text-2xl font-semibold">{formatBytes(storage._sum.sizeBytes ?? 0)}</p>
        </Card>
      </div>

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Creaciones recientes</h2>
          <Link href="/studio/gallery" className="text-sm text-violet-300 hover:underline">
            Ver galería
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted">
            <Images className="mb-2 h-8 w-8" />
            Aún no tienes creaciones. ¡Empieza generando una imagen o sube una al editor!
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {recent.map((a) => (
              <Link key={a.id} href={a.kind === "IMAGE" ? `/studio/editor?asset=${a.id}` : "/studio/gallery"} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-surface-2">
                <img src={`/api/assets/${a.id}/file${a.thumbKey ? "?thumb=1" : ""}`} alt={a.title ?? ""} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
                {a.kind === "VIDEO" && <Film className="absolute right-1.5 top-1.5 h-4 w-4 text-white drop-shadow" />}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
