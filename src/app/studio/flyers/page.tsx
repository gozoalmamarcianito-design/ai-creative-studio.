import { LayoutTemplate } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { FlyerList } from "@/components/flyer/flyer-list";

export const metadata = { title: "Flyers" };

export default function FlyersPage() {
  return (
    <>
      <PageHeader title="Generador de flyers" description="Diseña flyers para redes sociales e impresión, con textos y fondos generados por IA." icon={<LayoutTemplate className="h-5 w-5" />} />
      <FlyerList />
    </>
  );
}
