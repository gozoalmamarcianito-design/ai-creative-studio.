import { ImagePlus } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { PageHeader } from "@/components/ui";
import { ImageGenerator } from "@/components/studio/image-generator";

export const metadata = { title: "Generar imágenes" };

export default async function GeneratePage({ searchParams }: { searchParams: Promise<{ style?: string }> }) {
  const user = (await getCurrentUser())!;
  const { style } = await searchParams;
  return (
    <>
      <PageHeader title="Generador de imágenes" description="Convierte tus ideas en imágenes con modelos de IA y estilos artísticos." icon={<ImagePlus className="h-5 w-5" />} />
      <ImageGenerator isAdmin={user.role === "ADMIN"} initialStyle={style ?? null} />
    </>
  );
}
