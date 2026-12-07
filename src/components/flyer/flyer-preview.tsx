"use client";

import { useMemo } from "react";
import { renderFlyerSvg, type FlyerData } from "@/lib/flyer";
import { cn } from "@/components/ui";

/** Vista previa en vivo: usa exactamente el mismo renderizador SVG que la exportación. */
export function FlyerPreview({ templateId, data, className }: { templateId: string; data: FlyerData; className?: string }) {
  const svg = useMemo(
    () =>
      renderFlyerSvg(templateId, data, {
        backgroundHref: data.backgroundAssetId ? `/api/assets/${data.backgroundAssetId}/file` : null,
        logoHref: data.logoAssetId ? `/api/assets/${data.logoAssetId}/file` : null,
      }).svg,
    [templateId, data],
  );
  // El SVG se genera con todos los textos escapados (escapeXml), por lo que es seguro insertarlo.
  return <div className={cn("overflow-hidden rounded-xl shadow-2xl [&>svg]:block [&>svg]:h-auto [&>svg]:w-full", className)} dangerouslySetInnerHTML={{ __html: svg }} />;
}
