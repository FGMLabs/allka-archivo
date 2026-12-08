import { catalog, type Design } from "./index";

/** The designs the resale pages show. */
export const resaleDesigns: Design[] = catalog.designs;

export function resaleDesign(slug: string): Design | undefined {
  return resaleDesigns.find((design) => design.slug === slug);
}

/** The title of the drop a design came out in. */
export function dropTitleOf(design: Design): string {
  return catalog.drops.find((drop) => drop.id === design.dropId)?.title ?? "";
}

/** Where the resale of a garment's design is, or the resale's front page if it has none. */
export function resalePathOf(tokenId: number): string {
  const design = catalog.designs.find((d) => d.tokenIds.includes(tokenId));
  return design ? `/reventa/${design.slug}` : "/reventa";
}
