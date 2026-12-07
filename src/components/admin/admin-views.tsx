"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, Search, Trash2, XCircle } from "lucide-react";
import { Badge, Button, Card, Field, Input, Select, Spinner, Tabs, Toggle, Alert } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { api, errorMessage, formatBytes, formatDate } from "@/lib/api-client";
import { useFetch } from "@/lib/hooks";
import { ROLE_LABELS, type RoleName } from "@/lib/roles";
import { JOB_TYPE_LABELS } from "@/lib/constants";
import type { Capability, JobDTO, ProviderDTO } from "@/lib/types";
import { JobStatusBadge } from "@/components/studio/shared";

// ------------------------------------------------------------------ resumen
interface Stats {
  users: number;
  byRole: Record<string, number>;
  images: number;
  videos: number;
  storageBytes: number;
  jobs7d: Record<string, number>;
  jobsByProvider: Record<string, number>;
  failures7d: number;
  perDay: { date: string; count: number }[];
}

export function AdminOverview() {
  const { data, error } = useFetch<Stats>("/api/admin/stats");
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Spinner />;
  const total7d = Object.values(data.jobs7d).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...data.perDay.map((d) => d.count));
  const tiles = [
    { label: "Usuarios", value: data.users, sub: Object.entries(data.byRole).map(([r, n]) => `${n} ${ROLE_LABELS[r as RoleName].toLowerCase()}`).join(" · ") },
    { label: "Imágenes / videos", value: `${data.images} / ${data.videos}` },
    { label: "Almacenamiento", value: formatBytes(data.storageBytes) },
    { label: "Trabajos (7 días)", value: total7d, sub: `${data.failures7d} con error` },
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label}>
            <p className="text-sm text-muted">{t.label}</p>
            <p className="mt-2 text-2xl font-semibold">{t.value}</p>
            {t.sub && <p className="mt-1 text-xs text-muted">{t.sub}</p>}
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-4 font-semibold">Trabajos por día</h3>
          {data.perDay.length === 0 ? (
            <p className="text-sm text-muted">Sin actividad en los últimos 7 días.</p>
          ) : (
            <ul className="space-y-2">
              {data.perDay.map((d) => (
                <li key={d.date} className="grid grid-cols-[90px_1fr_40px] items-center gap-3 text-sm">
                  <span className="text-muted">{d.date.slice(5)}</span>
                  <span className="h-2.5 rounded-full bg-violet-500" style={{ width: `${(d.count / max) * 100}%` }} />
                  <span className="text-right tabular-nums">{d.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h3 className="mb-4 font-semibold">Uso por proveedor (7 días)</h3>
          <ul className="space-y-2 text-sm">
            {Object.entries(data.jobsByProvider).map(([p, n]) => (
              <li key={p} className="flex justify-between border-b border-border pb-2">
                <span>{p}</span>
                <span className="tabular-nums">{n}</span>
              </li>
            ))}
            {Object.keys(data.jobsByProvider).length === 0 && <li className="text-muted">Sin datos.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ usuarios
interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: RoleName;
  status: "ACTIVE" | "SUSPENDED";
  dailyQuota: number | null;
  createdAt: string;
  lastLoginAt: string | null;
  usedToday: number;
  _count: { assets: number; jobs: number };
}

export function AdminUsers({ meId }: { meId: string }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [url, setUrl] = useState("/api/admin/users");
  const { data, loading, setData } = useFetch<{ users: AdminUser[] }>(url);

  async function update(u: AdminUser, patch: Partial<AdminUser>) {
    try {
      const r = await api.patch<{ user: AdminUser }>(`/api/admin/users/${u.id}`, patch);
      setData((d) => (d ? { users: d.users.map((x) => (x.id === u.id ? { ...x, ...r.user } : x)) } : d));
      toast("Usuario actualizado", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }
  async function remove(u: AdminUser) {
    if (!confirm(`¿Eliminar a ${u.email} y todos sus archivos?`)) return;
    try {
      await api.del(`/api/admin/users/${u.id}`);
      setData((d) => (d ? { users: d.users.filter((x) => x.id !== u.id) } : d));
    } catch (e) {
      toast(errorMessage(e), "error");
    }
  }

  return (
    <Card className="p-0">
      <form
        className="flex gap-2 border-b border-border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          setUrl(`/api/admin/users?q=${encodeURIComponent(q)}`);
        }}
      >
        <Input aria-label="Buscar usuarios" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o correo" />
        <Button type="submit" variant="secondary" icon={<Search className="h-4 w-4" />}>
          Buscar
        </Button>
      </form>
      {loading || !data ? (
        <div className="p-6">
          <Spinner />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm" data-testid="users-table">
            <thead className="text-left text-xs uppercase text-muted">
              <tr className="border-b border-border">
                <th className="p-3">Usuario</th>
                <th className="p-3">Rol</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Cuota diaria</th>
                <th className="p-3">Uso hoy</th>
                <th className="p-3">Archivos</th>
                <th className="p-3">Último acceso</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className="border-b border-border/60">
                  <td className="p-3">
                    <p className="font-medium">{u.name}</p>
                    <p className="text-xs text-muted">{u.email}</p>
                  </td>
                  <td className="p-3">
                    <Select aria-label={`Rol de ${u.email}`} value={u.role} onChange={(e) => update(u, { role: e.target.value as RoleName })} className="h-8 w-36" disabled={u.id === meId}>
                      {(Object.keys(ROLE_LABELS) as RoleName[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="p-3">
                    <button
                      disabled={u.id === meId}
                      onClick={() => update(u, { status: u.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" })}
                      className="disabled:opacity-50"
                      title="Cambiar estado"
                    >
                      <Badge tone={u.status === "ACTIVE" ? "success" : "danger"}>{u.status === "ACTIVE" ? "Activo" : "Suspendido"}</Badge>
                    </button>
                  </td>
                  <td className="p-3">
                    <Input
                      aria-label={`Cuota de ${u.email}`}
                      className="h-8 w-28"
                      placeholder="Por rol"
                      defaultValue={u.dailyQuota ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        const next = v === "" ? null : Number(v);
                        if (next !== u.dailyQuota && (next === null || Number.isInteger(next))) update(u, { dailyQuota: next });
                      }}
                    />
                  </td>
                  <td className="p-3 tabular-nums">{u.usedToday}</td>
                  <td className="p-3 tabular-nums">{u._count.assets}</td>
                  <td className="p-3 text-xs text-muted">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "—"}</td>
                  <td className="p-3">
                    {u.id !== meId && (
                      <Button size="icon" variant="ghost" onClick={() => remove(u)} aria-label={`Eliminar ${u.email}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ ajustes
interface Settings {
  quotaUser: number;
  quotaEditor: number;
  quotaAdmin: number;
  generationsPerMinute: number;
  maxUploadMb: number;
  allowRegistration: boolean;
  disabledProviders: string[];
  defaultProviders: Record<Capability, string | null>;
}
const CAPS: { key: Capability; label: string }[] = [
  { key: "imageGenerate", label: "Generación de imágenes" },
  { key: "imageEdit", label: "Edición de imágenes" },
  { key: "video", label: "Video" },
  { key: "text", label: "Texto y visión" },
];

export function AdminSettings() {
  const toast = useToast();
  const { data, error } = useFetch<{ settings: Settings; providers: ProviderDTO[]; system: { storage: string; workerMode: string; workerConcurrency: number; mail: boolean; appUrl: string } }>("/api/admin/settings");
  const [s, setS] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (data) setS(data.settings);
  }, [data]);
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data || !s) return <Spinner />;

  async function save() {
    setSaving(true);
    try {
      const r = await api.put<{ settings: Settings }>("/api/admin/settings", s);
      setS(r.settings);
      toast("Configuración guardada", "success");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  }
  const num = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) });

  return (
    <div className="space-y-5">
      <Card>
        <h3 className="mb-4 font-semibold">Proveedores de IA</h3>
        <p className="mb-4 text-sm text-muted">
          Las claves API se configuran sólo en las variables de entorno del servidor (archivo <code>.env</code>) y nunca se muestran ni se guardan en la base de datos.
        </p>
        <div className="grid gap-3 md:grid-cols-2" data-testid="providers-admin">
          {data.providers.map((p) => (
            <div key={p.id} className="rounded-xl border border-border bg-surface-2/50 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-xs text-muted">{p.description}</p>
                </div>
                {p.configured ? (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3 w-3" /> Configurado
                  </Badge>
                ) : (
                  <Badge tone="warning">
                    <XCircle className="h-3 w-3" /> Sin clave
                  </Badge>
                )}
              </div>
              {!p.configured && p.envKeys.length > 0 && (
                <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-amber-200">
                  <KeyRound className="h-3.5 w-3.5" /> Define <code className="rounded bg-black/30 px-1">{p.envKeys.join(", ")}</code>
                  {p.docsUrl && (
                    <a href={p.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">
                      obtener clave <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1">
                {p.capabilities.map((c) => (
                  <Badge key={c} tone="brand">
                    {CAPS.find((x) => x.key === c)?.label}
                    {p.models[c] ? ` · ${p.models[c]}` : ""}
                  </Badge>
                ))}
              </div>
              <div className="mt-3">
                <Toggle
                  label="Habilitado"
                  checked={!s.disabledProviders.includes(p.id)}
                  onChange={(v) => setS({ ...s, disabledProviders: v ? s.disabledProviders.filter((x) => x !== p.id) : [...s.disabledProviders, p.id] })}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CAPS.map((c) => (
            <Field key={c.key} label={`Predeterminado: ${c.label}`} htmlFor={`def-${c.key}`}>
              <Select
                id={`def-${c.key}`}
                value={s.defaultProviders[c.key] ?? ""}
                onChange={(e) => setS({ ...s, defaultProviders: { ...s.defaultProviders, [c.key]: e.target.value || null } })}
              >
                <option value="">Automático</option>
                {data.providers
                  .filter((p) => p.capabilities.includes(c.key))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </Select>
            </Field>
          ))}
        </div>
      </Card>

      <Card>
        <h3 className="mb-4 font-semibold">Límites de uso</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Cuota diaria Usuario" htmlFor="q-user" hint="0 = ∞">
            <Input id="q-user" type="number" min={0} value={s.quotaUser} onChange={num("quotaUser")} />
          </Field>
          <Field label="Cuota diaria Editor" htmlFor="q-editor" hint="0 = ∞">
            <Input id="q-editor" type="number" min={0} value={s.quotaEditor} onChange={num("quotaEditor")} />
          </Field>
          <Field label="Cuota diaria Admin" htmlFor="q-admin" hint="0 = ∞">
            <Input id="q-admin" type="number" min={0} value={s.quotaAdmin} onChange={num("quotaAdmin")} />
          </Field>
          <Field label="Generaciones / minuto" htmlFor="q-rpm">
            <Input id="q-rpm" type="number" min={1} value={s.generationsPerMinute} onChange={num("generationsPerMinute")} />
          </Field>
          <Field label="Tamaño máx. subida (MB)" htmlFor="q-upload">
            <Input id="q-upload" type="number" min={1} max={100} value={s.maxUploadMb} onChange={num("maxUploadMb")} />
          </Field>
        </div>
        <div className="mt-4 max-w-sm">
          <Toggle label="Permitir registro de nuevos usuarios" checked={s.allowRegistration} onChange={(v) => setS({ ...s, allowRegistration: v })} />
        </div>
      </Card>

      <Card>
        <h3 className="mb-3 font-semibold">Sistema</h3>
        <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div><dt className="text-muted">Almacenamiento</dt><dd>{data.system.storage}</dd></div>
          <div><dt className="text-muted">Worker</dt><dd>{data.system.workerMode} × {data.system.workerConcurrency}</dd></div>
          <div><dt className="text-muted">Correo SMTP</dt><dd>{data.system.mail ? "Configurado" : "No configurado"}</dd></div>
          <div className="lg:col-span-2"><dt className="text-muted">URL pública</dt><dd className="truncate">{data.system.appUrl}</dd></div>
        </dl>
      </Card>

      <div className="flex justify-end">
        <Button onClick={save} loading={saving} size="lg">
          Guardar configuración
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ registros
interface AuditRow {
  id: string;
  action: string;
  target: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  user: { email: string; name: string } | null;
}

export function AdminLogs() {
  const [tab, setTab] = useState<"audit" | "jobs">("jobs");
  const [status, setStatus] = useState("");
  const audit = useFetch<{ logs: AuditRow[] }>(tab === "audit" ? "/api/admin/logs?type=audit&limit=200" : null);
  const jobs = useFetch<{ jobs: (JobDTO & { user: { email: string } })[] }>(tab === "jobs" ? `/api/admin/logs?type=jobs&limit=200${status ? `&status=${status}` : ""}` : null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs<"audit" | "jobs">
          value={tab}
          onChange={setTab}
          items={[
            { value: "jobs", label: "Generaciones" },
            { value: "audit", label: "Auditoría" },
          ]}
        />
        {tab === "jobs" && (
          <Select aria-label="Estado" value={status} onChange={(e) => setStatus(e.target.value)} className="w-44">
            <option value="">Todos los estados</option>
            <option value="FAILED">Con error</option>
            <option value="SUCCEEDED">Completados</option>
            <option value="RUNNING">En proceso</option>
            <option value="QUEUED">En cola</option>
          </Select>
        )}
      </div>
      <Card className="overflow-x-auto p-0">
        {tab === "jobs" ? (
          !jobs.data ? (
            <div className="p-6"><Spinner /></div>
          ) : (
            <table className="w-full min-w-[800px] text-sm">
              <thead className="text-left text-xs uppercase text-muted">
                <tr className="border-b border-border">
                  <th className="p-3">Fecha</th>
                  <th className="p-3">Usuario</th>
                  <th className="p-3">Tipo</th>
                  <th className="p-3">Proveedor</th>
                  <th className="p-3">Estado</th>
                  <th className="p-3">Intentos</th>
                  <th className="p-3">Error</th>
                </tr>
              </thead>
              <tbody>
                {jobs.data.jobs.map((j) => (
                  <tr key={j.id} className="border-b border-border/60">
                    <td className="p-3 text-xs text-muted">{formatDate(j.createdAt)}</td>
                    <td className="p-3">{j.user.email}</td>
                    <td className="p-3">{JOB_TYPE_LABELS[j.type]}</td>
                    <td className="p-3">{j.provider}{j.model ? <span className="text-xs text-muted"> · {j.model}</span> : null}</td>
                    <td className="p-3"><JobStatusBadge status={j.status} /></td>
                    <td className="p-3 tabular-nums">{j.attempts}</td>
                    <td className="max-w-xs truncate p-3 text-xs text-red-300" title={j.error ?? ""}>{j.status === "SUCCEEDED" ? "" : j.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : !audit.data ? (
          <div className="p-6"><Spinner /></div>
        ) : (
          <table className="w-full min-w-[700px] text-sm">
            <thead className="text-left text-xs uppercase text-muted">
              <tr className="border-b border-border">
                <th className="p-3">Fecha</th>
                <th className="p-3">Usuario</th>
                <th className="p-3">Acción</th>
                <th className="p-3">Detalles</th>
              </tr>
            </thead>
            <tbody>
              {audit.data.logs.map((l) => (
                <tr key={l.id} className="border-b border-border/60">
                  <td className="p-3 text-xs text-muted">{formatDate(l.createdAt)}</td>
                  <td className="p-3">{l.user?.email ?? "—"}</td>
                  <td className="p-3"><code className="text-xs">{l.action}</code></td>
                  <td className="max-w-md truncate p-3 text-xs text-muted">{Object.keys(l.metadata ?? {}).length ? JSON.stringify(l.metadata) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
