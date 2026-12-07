import { route, ok, parseJson } from "@/server/http";
import { requirePermission } from "@/server/auth/session";
import { getSettings, settingsSchema, updateSettings } from "@/server/settings";
import { listProviders } from "@/server/ai/registry";
import { mailConfigured } from "@/server/mail";
import { env } from "@/server/env";
import { audit } from "@/server/audit";

export const GET = route(async () => {
  await requirePermission("settings.manage");
  const e = env();
  return ok({
    settings: await getSettings(),
    providers: await listProviders(),
    system: { storage: e.STORAGE_DRIVER, workerMode: e.WORKER_MODE, workerConcurrency: e.WORKER_CONCURRENCY, mail: mailConfigured(), appUrl: e.APP_URL },
  });
});

export const PUT = route(async (req) => {
  const admin = await requirePermission("settings.manage");
  const patch = await parseJson(req, settingsSchema.partial());
  const settings = await updateSettings(patch);
  await audit("admin.settings_update", { userId: admin.id, metadata: patch });
  return ok({ settings });
});
