import { notFound } from "next/navigation";
import { Suspense } from "react";

import { resaleDesign, resaleDesigns } from "@/catalog/resale";
import { DesignResale } from "@/components/resale/Resale";

/** Every design of the catalog is prerendered. */
export function generateStaticParams() {
  return resaleDesigns.map((design) => ({ design: design.slug }));
}

export default function DesignResalePage({ params }: PageProps<"/reventa/[design]">) {
  return (
    <Suspense fallback={<section className="section small muted">…</section>}>
      {params.then(({ design }) => {
        // Only the short names of designs in the catalog have a page: "2a", not "2A" or "2a/".
        if (!/^[0-9a-z-]{1,40}$/.test(design) || !resaleDesign(design)) notFound();
        return <DesignResale slug={design} />;
      })}
    </Suspense>
  );
}
