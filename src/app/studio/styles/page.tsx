import { Palette } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { PageHeader } from "@/components/ui";
import { StylesManager } from "@/components/studio/styles-manager";
import { can } from "@/lib/roles";

export const metadata = { title: "Estilos artísticos" };

export default async function StylesPage() {
  const user = (await getCurrentUser())!;
  return (
    <>
      <PageHeader title="Estilos artísticos" description="Estilos predefinidos que se aplican a tus prompts. Elige uno para generar con él." icon={<Palette className="h-5 w-5" />} />
      <StylesManager canManage={can(user.role, "styles.manage")} />
    </>
  );
}
