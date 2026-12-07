"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

const ITEMS = [
  { href: "/studio/admin", label: "Resumen" },
  { href: "/studio/admin/users", label: "Usuarios" },
  { href: "/studio/admin/settings", label: "Servicios y límites" },
  { href: "/studio/admin/logs", label: "Registros" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1" aria-label="Administración">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} className={cn("rounded-lg px-3 py-1.5 text-sm", path === i.href ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-white")}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
