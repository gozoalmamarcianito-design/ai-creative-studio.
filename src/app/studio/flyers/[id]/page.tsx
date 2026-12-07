import { FlyerEditor } from "@/components/flyer/flyer-editor";

export const metadata = { title: "Editar flyer" };

export default async function FlyerEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FlyerEditor id={id} />;
}
