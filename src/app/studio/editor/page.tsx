import { Suspense } from "react";
import { Wand2 } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { PageHeader, Spinner } from "@/components/ui";
import { ImageEditor } from "@/components/editor/image-editor";

export const metadata = { title: "Editor" };

export default async function EditorPage() {
  const user = (await getCurrentUser())!;
  return (
    <>
      <PageHeader title="Editor de imágenes" description="Ajusta, recorta, añade texto y transforma tus imágenes con IA." icon={<Wand2 className="h-5 w-5" />} />
      <Suspense fallback={<Spinner />}>
        <ImageEditor isAdmin={user.role === "ADMIN"} />
      </Suspense>
    </>
  );
}
