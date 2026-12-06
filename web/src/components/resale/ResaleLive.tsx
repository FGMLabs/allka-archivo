"use client";

import type { Design } from "@/catalog";
import { dropTitleOf, resaleDesigns } from "@/catalog/resale";
import { useResale } from "@/hooks/useResale";

import { DesignResaleView } from "./DesignResale";
import { ResaleIndexView } from "./ResaleIndex";

/** The resale's front page, read from the market contract. */
export function LiveResaleIndex() {
  // The front page of the resale is for browsing: it asks half as often as the page of a design.
  const { books, isError } = useResale(resaleDesigns, 20_000);
  const items = resaleDesigns.map((design) => ({
    design,
    dropTitle: dropTitleOf(design),
    book: books.get(design.slug),
  }));
  return <ResaleIndexView items={items} isError={isError} />;
}

/** The resale of one design, read from the market contract. */
export function LiveDesignResale({ design }: { design: Design }) {
  const { books, isError, refetch } = useResale([design]);
  return (
    <DesignResaleView
      design={design}
      dropTitle={dropTitleOf(design)}
      book={books.get(design.slug)}
      isError={isError}
      preview={false}
      onChange={refetch}
    />
  );
}
