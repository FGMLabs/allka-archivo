import { network } from "@/config/network";

import { catalog, type Design } from "./index";
import { previewDesigns, previewDropTitle } from "./resalePreview";

/** Whether the resale pages show sample data: where the market with offers is not deployed yet. */
export const resalePreview = !network.resale;

/** The designs the resale pages show: the catalog's, or the sample's in the preview. */
export const resaleDesigns: Design[] = resalePreview ? previewDesigns : catalog.designs;

export function resaleDesign(slug: string): Design | undefined {
  return resaleDesigns.find((design) => design.slug === slug);
}

/** The title of the drop a design came out in. */
export function dropTitleOf(design: Design): string {
  if (resalePreview) return previewDropTitle;
  return catalog.drops.find((drop) => drop.id === design.dropId)?.title ?? "";
}

/** Where the resale of a garment's design is, or the resale's front page if it has none. */
export function resalePathOf(tokenId: number): string {
  const design = resalePreview ? undefined : catalog.designs.find((d) => d.tokenIds.includes(tokenId));
  return design ? `/reventa/${design.slug}` : "/reventa";
}
