import { route, ok } from "@/server/http";
import { requireUser } from "@/server/auth/session";
import { listProviders } from "@/server/ai/registry";
import { getSettings } from "@/server/settings";

/** Estado de los proveedores. Los nombres de variables sólo se muestran al administrador. */
export const GET = route(async () => {
  const user = await requireUser();
  const [providers, settings] = await Promise.all([listProviders(), getSettings()]);
  const isAdmin = user.role === "ADMIN";
  return ok({
    providers: providers.map((p) => ({ ...p, envKeys: isAdmin ? p.envKeys : p.envKeys.length ? ["(configuración del servidor)"] : [] })),
    defaults: settings.defaultProviders,
  });
});
