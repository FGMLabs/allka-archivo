/**
 * What the avatar can try on in the fitting room: the pieces of Allka Archivo (NFTs on the network) and pieces of
 * allka drops shown as a preview, which cannot be bought here yet. Until each piece has its own 3D model, the avatar
 * wears a simple version of it: a shape, colors and a pattern.
 */
import { catalog, dropOfGarment } from "./index";

export type Slot = "top" | "bottom" | "accessory";
export type WearableKind = "tee" | "tank" | "hoodie" | "jacket" | "backpack" | "shorts";
export type Pattern = "camo" | "rib";

export interface WearableColor {
  /** Shown on the color button, in Spanish and English. */
  name: { es: string; en: string };
  color: string;
  accent: string;
}

export interface Wearable {
  id: string;
  name: { es: string; en: string };
  drop: string;
  slot: Slot;
  kind: WearableKind;
  colors: WearableColor[];
  pattern?: Pattern;
  /** Set when the piece is an NFT of Allka Archivo: then it can be bought and owned. */
  tokenId?: number;
}

/** What the avatar wears in one slot: the piece and its color. */
export interface PieceLook {
  kind: WearableKind;
  color: string;
  accent: string;
  pattern?: Pattern;
}

export type OutfitLook = Partial<Record<Slot, PieceLook>>;

/** The chosen piece and color per slot, as kept on the phone. */
export type Outfit = Partial<Record<Slot, { id: string; color: number }>>;

const BLACK = { name: { es: "Negro", en: "Black" }, color: "#141414", accent: "#f2f2f2" };
const WHITE = { name: { es: "Blanco", en: "White" }, color: "#efefef", accent: "#141414" };

/** Drop camo (Nov 2026): cotton tees in white and black, a black rib tank top and the camo backpack. Preview only. */
const DROP_CAMO: Wearable[] = [
  {
    id: "camo-remera",
    name: { es: "Remera de algodón", en: "Cotton tee" },
    drop: "DROP CAMO",
    slot: "top",
    kind: "tee",
    colors: [WHITE, BLACK],
  },
  {
    id: "camo-musculosa",
    name: { es: "Musculosa de rib", en: "Rib tank top" },
    drop: "DROP CAMO",
    slot: "top",
    kind: "tank",
    colors: [BLACK],
    pattern: "rib",
  },
  {
    id: "camo-mochila",
    name: { es: "Mochila camo", en: "Camo backpack" },
    drop: "DROP CAMO",
    slot: "accessory",
    kind: "backpack",
    colors: [{ name: { es: "Camuflada", en: "Camo" }, color: "#5f6142", accent: "#3b3e27" }],
    pattern: "camo",
  },
];

/** The Allka Archivo pieces of the catalog, which are NFTs on the network. */
const ARCHIVE: Wearable[] = Object.values(catalog.garments).map((garment) => ({
  id: `nft-${garment.tokenId}`,
  name: { es: garment.name, en: garment.name },
  drop: dropOfGarment(garment.tokenId)?.title ?? "",
  slot: "top" as const,
  kind: garment.look.kind,
  colors: [{ name: { es: "Única", en: "One" }, color: garment.look.color, accent: garment.look.accent }],
  tokenId: garment.tokenId,
}));

export const wearables: Wearable[] = [...DROP_CAMO, ...ARCHIVE];

export function wearableById(id: string): Wearable | undefined {
  return wearables.find((wearable) => wearable.id === id);
}

export function wearableOfToken(tokenId: number): Wearable | undefined {
  return wearables.find((wearable) => wearable.tokenId === tokenId);
}

/** What the avatar shows for an outfit. Pieces that no longer exist in the catalog are skipped. */
export function lookOf(outfit: Outfit): OutfitLook {
  const look: OutfitLook = {};
  for (const slot of ["top", "bottom", "accessory"] as const) {
    const chosen = outfit[slot];
    if (!chosen) continue;
    const wearable = wearableById(chosen.id);
    const color = wearable?.colors[chosen.color] ?? wearable?.colors[0];
    if (wearable && color) look[slot] = { kind: wearable.kind, color: color.color, accent: color.accent, pattern: wearable.pattern };
  }
  return look;
}
