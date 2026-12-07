import { ProjectDetail } from "@/components/studio/projects";

export const metadata = { title: "Proyecto" };

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectDetail id={id} />;
}
