import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-bold text-gradient">404</p>
      <p className="text-muted">La página que buscas no existe.</p>
      <Link href="/" className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">
        Volver al inicio
      </Link>
    </main>
  );
}
