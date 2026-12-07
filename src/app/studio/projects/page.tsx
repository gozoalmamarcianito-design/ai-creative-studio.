import { FolderKanban } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { ProjectsList } from "@/components/studio/projects";

export const metadata = { title: "Proyectos" };

export default function ProjectsPage() {
  return (
    <>
      <PageHeader title="Proyectos" description="Agrupa imágenes, videos y flyers por campaña o cliente." icon={<FolderKanban className="h-5 w-5" />} />
      <ProjectsList />
    </>
  );
}
