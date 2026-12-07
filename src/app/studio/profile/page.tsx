import { UserCircle } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { PageHeader } from "@/components/ui";
import { ProfileView } from "@/components/studio/profile";

export const metadata = { title: "Mi perfil" };

export default async function ProfilePage() {
  const user = (await getCurrentUser())!;
  return (
    <>
      <PageHeader title="Mi perfil" description="Datos de tu cuenta, seguridad y consumo." icon={<UserCircle className="h-5 w-5" />} />
      <ProfileView user={{ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt.toISOString() }} />
    </>
  );
}
