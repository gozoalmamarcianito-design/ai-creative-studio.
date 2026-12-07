"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  ImagePlus,
  Wand2,
  LayoutTemplate,
  Film,
  Palette,
  Images,
  FolderKanban,
  UserCircle,
  Shield,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { Logo } from "./logo";
import { cn } from "@/components/ui";
import { ROLE_LABELS, can } from "@/lib/roles";
import type { CurrentUser } from "@/lib/types";
import { api } from "@/lib/api-client";

const NAV = [
  { href: "/studio", label: "Inicio", icon: LayoutDashboard, exact: true },
  { href: "/studio/generate", label: "Generar imágenes", icon: ImagePlus },
  { href: "/studio/editor", label: "Editor", icon: Wand2 },
  { href: "/studio/flyers", label: "Flyers", icon: LayoutTemplate },
  { href: "/studio/videos", label: "Videos", icon: Film },
  { href: "/studio/styles", label: "Estilos", icon: Palette },
  { href: "/studio/gallery", label: "Galería", icon: Images },
  { href: "/studio/projects", label: "Proyectos", icon: FolderKanban },
];

export function StudioShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await api.post("/api/auth/logout").catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const items = [...NAV, { href: "/studio/profile", label: "Mi perfil", icon: UserCircle }];
  if (can(user.role, "admin.access")) items.push({ href: "/studio/admin", label: "Administración", icon: Shield });

  const nav = (
    <nav className="flex flex-1 flex-col gap-1" aria-label="Navegación principal">
      {items.map((it) => {
        const active = "exact" in it && it.exact ? pathname === it.href : pathname.startsWith(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
              active ? "bg-violet-600/15 text-white ring-1 ring-violet-500/30" : "text-zinc-400 hover:bg-surface-2 hover:text-white",
            )}
            aria-current={active ? "page" : undefined}
          >
            <it.icon className={cn("h-4.5 w-4.5", active && "text-violet-300")} />
            {it.label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="mt-4 border-t border-border pt-4">
      <div className="mb-3 flex items-center gap-3 px-1">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-violet-600 to-cyan-500 text-sm font-semibold text-white">
          {user.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white" data-testid="user-name">{user.name}</p>
          <p className="truncate text-xs text-muted">{ROLE_LABELS[user.role]}</p>
        </div>
      </div>
      <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-zinc-400 hover:bg-surface-2 hover:text-white">
        <LogOut className="h-4 w-4" /> Cerrar sesión
      </button>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface/95 p-4 lg:flex">
        <div className="mb-6 px-1">
          <Logo href="/studio" />
        </div>
        {nav}
        {footer}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-bg/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo href="/studio" />
        <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-zinc-300 hover:bg-surface-2" aria-label="Abrir menú">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-border bg-surface p-4">
            <div className="mb-6 flex items-center justify-between">
              <Logo href="/studio" />
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-zinc-300" aria-label="Cerrar menú">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {footer}
          </aside>
        </div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>
  );
}
