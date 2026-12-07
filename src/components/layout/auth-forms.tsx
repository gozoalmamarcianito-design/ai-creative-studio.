"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, Alert } from "@/components/ui";
import { api, errorMessage } from "@/lib/api-client";

function safeNext(n: string | null) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/studio";
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await api.post("/api/auth/login", { email: f.get("email"), password: f.get("password") });
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Inicia sesión</h1>
        <p className="mt-1 text-sm text-muted">Bienvenido de nuevo a tu estudio creativo.</p>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Correo electrónico" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña" htmlFor="password" hint={<Link href="/forgot-password" className="text-violet-300 hover:underline">¿La olvidaste?</Link>}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" className="w-full" loading={loading}>
        Entrar
      </Button>
      <p className="text-center text-sm text-muted">
        ¿No tienes cuenta? <Link href="/register" className="text-violet-300 hover:underline">Regístrate</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) return setError("Las contraseñas no coinciden");
    setLoading(true);
    setError(null);
    try {
      await api.post("/api/auth/register", { name: f.get("name"), email: f.get("email"), password: f.get("password") });
      router.replace("/studio");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Crea tu cuenta</h1>
        <p className="mt-1 text-sm text-muted">Empieza a crear con inteligencia artificial.</p>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Nombre" htmlFor="name">
        <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} />
      </Field>
      <Field label="Correo electrónico" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Contraseña" htmlFor="password" hint="Mín. 10, con mayúsculas, minúsculas y números">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label="Repite la contraseña" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Button type="submit" className="w-full" loading={loading}>
        Crear cuenta
      </Button>
      <p className="text-center text-sm text-muted">
        ¿Ya tienes cuenta? <Link href="/login" className="text-violet-300 hover:underline">Inicia sesión</Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      const r = await api.post<{ message: string }>("/api/auth/forgot", { email: f.get("email") });
      setDone(r.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Recupera tu contraseña</h1>
        <p className="mt-1 text-sm text-muted">Te enviaremos un enlace para crear una nueva.</p>
      </div>
      {done && <Alert tone="success">{done}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Correo electrónico" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Button type="submit" className="w-full" loading={loading}>
        Enviar enlace
      </Button>
      <p className="text-center text-sm text-muted">
        <Link href="/login" className="text-violet-300 hover:underline">Volver a iniciar sesión</Link>
      </p>
    </form>
  );
}

export function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) return setError("Las contraseñas no coinciden");
    setLoading(true);
    setError(null);
    try {
      await api.post("/api/auth/reset", { token, password: f.get("password") });
      setDone(true);
      setTimeout(() => router.push("/login"), 1500);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }
  if (!token) return <Alert tone="danger" title="Enlace incompleto">Abre el enlace completo que recibiste por correo.</Alert>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <h1 className="text-xl font-semibold">Nueva contraseña</h1>
      {done && <Alert tone="success">Contraseña actualizada. Redirigiendo…</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      <Field label="Nueva contraseña" htmlFor="password" hint="Mín. 10 caracteres">
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label="Repite la contraseña" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Button type="submit" className="w-full" loading={loading} disabled={done}>
        Guardar contraseña
      </Button>
    </form>
  );
}
