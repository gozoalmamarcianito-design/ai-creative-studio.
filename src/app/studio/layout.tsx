import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { StudioShell } from "@/components/layout/studio-shell";

export const dynamic = "force-dynamic";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <StudioShell user={{ id: user.id, email: user.email, name: user.name, role: user.role }}>{children}</StudioShell>;
}
