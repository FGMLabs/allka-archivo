/**
 * What the avatar can try on in the fitting room: garments of the allka store (allka.com.ar), which are bought there;
 * the pieces of Allka Archivo (NFTs on the network); and pieces of allka drops shown as a preview, which cannot be
 * bought here yet. The avatar wears a simple version of each piece: a shape, colors, a pattern and a few details.
 */
import { catalog, dropOfGarment } from "./index";
import type { StorePieceId } from "./store";

export type Slot = "top" | "bottom" | "accessory";
export type WearableKind = "tee" | "tank" | "hoodie" | "jacket" | "backpack" | "shorts";
export type Pattern = "camo" | "rib";
/** What is printed on the chest of a top: the allka word, the skull of BRB or the emblem of MYDAWG. */
export type Print = "allka" | "skull" | "emblem" | "none";

/** Details of a piece beyond its shape and color. */
export interface Details {
  print?: Print;
  /** Shorts down past the knee. */
  long?: boolean;
  /** Shorts with a waistband of another color. */
  waistband?: string;
  /** A stripe down the outer side of each leg, in the accent color. */
  sideStripes?: boolean;
  /** Spikes on the top and sides of a backpack. */
  spikes?: boolean;
}

export interface WearableColor {
  /** Shown on the color button, in Spanish and English. */
  name: { es: string; en: string };
  color: string;
  accent: string;
  /** For a store garment: a word in the file name of this color's photo in the store. */
  photoWord?: string;
}

export interface Wearable {
  id: string;
  name: { es: string; en: string };
  drop: string;
  slot: Slot;
  kind: WearableKind;
  colors: WearableColor[];
  pattern?: Pattern;
  details?: Details;
  /** Set when the piece is an NFT of Allka Archivo: then it can be bought and owned. */
  tokenId?: number;
  /** Set when the piece is a garment of the allka store: it is tried on here and bought at allka.com.ar. */
  store?: StorePieceId;
}

/** What the avatar wears in one slot: the piece and its color. */
export interface PieceLook {
  kind: WearableKind;
  color: string;
  accent: string;
  pattern?: Pattern;
  details?: Details;
}

export type OutfitLook = Partial<Record<Slot, PieceLook>>;

/** The chosen piece and color per slot, as kept on the phone. */
export type Outfit = Partial<Record<Slot, { id: string; color: number }>>;

const BLACK = { name: { es: "Negro", en: "Black" }, color: "#141414", accent: "#f2f2f2" };
const WHITE = { name: { es: "Blanco", en: "White" }, color: "#efefef", accent: "#141414" };
const NAVY = { name: { es: "Azul", en: "Blue" }, color: "#1d2a4c", accent: "#f2f2f2", photoWord: "azul" };
const RED = { name: { es: "Rojo", en: "Red" }, color: "#b3141d", accent: "#f2f2f2" };

/**
 * Garments of the allka store, by drop, in the order of its home page (08/12/2026): BRB, the current drop, and MYDAWG.
 * Shapes, colors and prints follow the store's photos. Name, photo and price shown with each come from the store.
 */
const STORE: Wearable[] = [
  {
    id: "store-brb-remera",
    name: { es: 'Remera "BRB"', en: 'Tee "BRB"' },
    drop: "BRB",
    slot: "top",
    kind: "tee",
    // Each color shows the store's photo of that color; the red one has its skull in black.
    colors: [{ ...BLACK, photoWord: "fotos-web-03" }, NAVY, { ...RED, accent: "#141414", photoWord: "fotos-web-01" }],
    details: { print: "skull" },
    store: "brbRemera",
  },
  {
    id: "store-brb-short",
    name: { es: 'Short "BRB"', en: 'Shorts "BRB"' },
    drop: "BRB",
    slot: "bottom",
    kind: "shorts",
    colors: [{ ...BLACK, photoWord: "fotos-web-06" }, NAVY, { ...RED, photoWord: "fotos-web-04" }],
    details: { long: true },
    store: "brbShort",
  },
  {
    id: "store-mydawg-remera",
    name: { es: 'Remera "MYDAWG"', en: 'Tee "MYDAWG"' },
    drop: "MYDAWG",
    slot: "top",
    kind: "tee",
    colors: [
      { ...WHITE, photoWord: "mydawg-01" },
      { ...BLACK, photoWord: "mydawg-02" },
    ],
    details: { print: "emblem" },
    store: "mydawgRemera",
  },
  {
    id: "store-mydawg-short",
    name: { es: 'Short "MYDAWG"', en: 'Shorts "MYDAWG"' },
    drop: "MYDAWG",
    slot: "bottom",
    kind: "shorts",
    colors: [BLACK],
    details: { waistband: "#d6d6d6", sideStripes: true },
    store: "mydawgShort",
  },
  {
    id: "store-nua-mochila",
    name: { es: 'Mochila "N.U.A" Dark', en: 'Backpack "N.U.A" Dark' },
    drop: "MYDAWG",
    slot: "accessory",
    kind: "backpack",
    colors: [{ name: { es: "Negro", en: "Black" }, color: "#101010", accent: "#1e1e1e" }],
    details: { spikes: true },
    store: "nuaBackpack",
  },
];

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

export const storeWearables: Wearable[] = STORE;

export const wearables: Wearable[] = [...STORE, ...DROP_CAMO, ...ARCHIVE];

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
    if (wearable && color) {
      look[slot] = {
        kind: wearable.kind,
        color: color.color,
        accent: color.accent,
        pattern: wearable.pattern,
        details: wearable.details,
      };
    }
  }
  return look;
}
