import { Film } from "lucide-react";
import { getCurrentUser } from "@/server/auth/session";
import { PageHeader } from "@/components/ui";
import { VideoStudio } from "@/components/studio/video-studio";

export const metadata = { title: "Videos" };

export default async function VideosPage() {
  const user = (await getCurrentUser())!;
  return (
    <>
      <PageHeader title="Generador de videos" description="Presentaciones animadas con tus imágenes y videos generados por IA." icon={<Film className="h-5 w-5" />} />
      <VideoStudio isAdmin={user.role === "ADMIN"} />
    </>
  );
}
