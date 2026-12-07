import { redirect } from "next/navigation";
import { Shield } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { can } from "@/lib/roles";
import { PageHeader } from "@/components/ui";
import { AdminNav } from "@/components/admin/admin-nav";

/** Protección por rol en el servidor: sólo administradores. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "admin.access")) redirect("/studio");
  return (
    <>
      <PageHeader title="Administración" description="Usuarios, servicios de IA, límites de uso y registros del sistema." icon={<Shield className="h-5 w-5" />} />
      <AdminNav />
      <div className="mt-6">{children}</div>
    </>
  );
}
