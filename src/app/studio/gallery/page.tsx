import { Images } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { Gallery } from "@/components/studio/gallery";

export const metadata = { title: "Galería" };

export default function GalleryPage() {
  return (
    <>
      <PageHeader title="Galería" description="Todas tus imágenes y videos, privados y organizados." icon={<Images className="h-5 w-5" />} />
      <Gallery />
    </>
  );
}
