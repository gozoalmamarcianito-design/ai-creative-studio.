import { AdminUsers } from "@/components/admin/admin-views";
import { getCurrentUser } from "@/server/auth/session";
export const metadata = { title: "Usuarios" };
export default async function Page() {
  const me = (await getCurrentUser())!;
  return <AdminUsers meId={me.id} />;
}
