import { notFound } from "next/navigation";
import { Suspense } from "react";

import { catalog, garmentOf } from "@/catalog";
import { GarmentView } from "@/components/GarmentView";

/** Every garment of the catalog is prerendered. */
export function generateStaticParams() {
  return Object.keys(catalog.garments).map((tokenId) => ({ tokenId }));
}

export default function GarmentPage({ params }: PageProps<"/prenda/[tokenId]">) {
  return (
    <Suspense fallback={<section className="section small muted">…</section>}>
      {params.then(({ tokenId }) => {
        // Only plain numbers of garments in the catalog have a page: "101", not "0101" or "101abc".
        const id = /^[1-9][0-9]{0,8}$/.test(tokenId) ? Number(tokenId) : undefined;
        if (id === undefined || !garmentOf(id)) notFound();
        return <GarmentView tokenId={id} />;
      })}
    </Suspense>
  );
}
