"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Field, Input, Badge, Alert } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, formatBytes, formatDate } from "@/lib/api-client";
import { useFetch } from "@/lib/hooks";
import { ROLE_LABELS, type RoleName } from "@/lib/roles";

interface Usage {
  usedToday: number;
  dailyLimit: number;
  images: number;
  videos: number;
  storageBytes: number;
  projects: number;
  flyers: number;
}

export function ProfileView({ user }: { user: { id: string; name: string; email: string; role: RoleName; createdAt: string } }) {
  const router = useRouter();
  const toast = useToast();
  const usage = useFetch<Usage>("/api/profile/usage");
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [delLoading, setDelLoading] = useState(false);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setSavingName(true);
    try {
      await api.patch("/api/profile", { name });
      toast("Perfil actualizado", "success");
      router.refresh();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSavingName(false);
    }
  }

  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    if (f.get("newPassword") !== f.get("confirm")) return setPwError("Las contraseñas no coinciden");
    setPwLoading(true);
    setPwError(null);
    try {
      await api.post("/api/profile/password", { currentPassword: f.get("currentPassword"), newPassword: f.get("newPassword") });
      form.reset();
      toast("Contraseña actualizada. Se cerraron tus otras sesiones.", "success");
    } catch (err) {
      setPwError(errorMessage(err));
    } finally {
      setPwLoading(false);
    }
  }

  async function deleteAccount() {
    const password = prompt("Esta acción elimina tu cuenta y TODOS tus archivos de forma permanente.\nEscribe tu contraseña para confirmar:");
    if (!password) return;
    setDelLoading(true);
    try {
      await api.del("/api/profile", { password });
      router.replace("/");
      router.refresh();
    } catch (err) {
      toast(errorMessage(err), "error");
      setDelLoading(false);
    }
  }

  const u = usage.data;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="font-semibold">Cuenta</h2>
        <div className="text-sm text-muted">
          <p>{user.email}</p>
          <p className="mt-1">
            <Badge tone="brand">{ROLE_LABELS[user.role]}</Badge> · Miembro desde {formatDate(user.createdAt)}
          </p>
        </div>
        <form onSubmit={saveName} className="flex items-end gap-2">
          <div className="flex-1">
            <Field label="Nombre" htmlFor="pf-name">
              <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required />
            </Field>
          </div>
          <Button type="submit" loading={savingName} disabled={name === user.name}>
            Guardar
          </Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Consumo</h2>
        {u && (
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-muted">Generaciones hoy</p>
              <p className="text-xl font-semibold">
                {u.usedToday} / {u.dailyLimit === 0 ? "∞" : u.dailyLimit}
              </p>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-muted">Almacenamiento</p>
              <p className="text-xl font-semibold">{formatBytes(u.storageBytes)}</p>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-muted">Imágenes / videos</p>
              <p className="text-xl font-semibold">
                {u.images} / {u.videos}
              </p>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="text-muted">Proyectos / flyers</p>
              <p className="text-xl font-semibold">
                {u.projects} / {u.flyers}
              </p>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Cambiar contraseña</h2>
        <form onSubmit={changePassword} className="space-y-3">
          {pwError && <Alert tone="danger">{pwError}</Alert>}
          <Field label="Contraseña actual" htmlFor="pf-cur">
            <Input id="pf-cur" name="currentPassword" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="Nueva contraseña" htmlFor="pf-new" hint="Mín. 10, mayúsculas, minúsculas y números">
            <Input id="pf-new" name="newPassword" type="password" autoComplete="new-password" required minLength={10} />
          </Field>
          <Field label="Repite la nueva contraseña" htmlFor="pf-conf">
            <Input id="pf-conf" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
          </Field>
          <Button type="submit" loading={pwLoading}>
            Actualizar contraseña
          </Button>
        </form>
      </Card>

      <Card className="border-red-500/30">
        <h2 className="font-semibold text-red-300">Zona de peligro</h2>
        <p className="mt-2 text-sm text-muted">Eliminar tu cuenta borra de forma permanente tus datos personales, proyectos, flyers, imágenes y videos.</p>
        <Button variant="danger" className="mt-4" onClick={deleteAccount} loading={delLoading}>
          Eliminar mi cuenta
        </Button>
      </Card>
    </div>
  );
}
