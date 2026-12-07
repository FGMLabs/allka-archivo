import { keccak256, toHex, type Hex } from "viem";

import { network, type NetworkName } from "@/config/network";

/**
 * The catalog: what the blockchain does not keep. Names, descriptions, photos and sizes of each garment, which
 * garments each drop has, and which garments are the same design. Price, opening time, whether a garment was sold
 * and who holds it always come from the contracts. In phase 4 this moves to the server's database and is loaded
 * from the administration panel.
 */
/** How a garment looks on the avatar, until each piece has its own 3D model. */
export interface AvatarLook {
  kind: "hoodie" | "tee" | "jacket";
  /** Main color of the fabric. */
  color: string;
  /** Color of the print, cuffs and details. */
  accent: string;
}

export interface Garment {
  tokenId: number;
  name: string;
  description: string;
  sizes: string[];
  look: AvatarLook;
  /** Fingerprint recorded in the sale contract. The site shows the garment as verified only if both match. */
  contentHash: Hex;
}

/**
 * A design: the garments created with the same fingerprint. The size is chosen when the garment is requested, so
 * every garment of a design gives the same right, and the resale market treats them as one and the same: an offer
 * to buy is made for the design, and the holder of any of its garments can take it.
 */
export interface Design {
  /** Its name in the address of its resale page: /reventa/2a. */
  slug: string;
  name: string;
  /** The fingerprint its garments share: what the market contract calls the design. */
  contentHash: Hex;
  look: AvatarLook;
  dropId: number;
  tokenIds: number[];
}

export interface CatalogDrop {
  id: number;
  title: string;
  tokenIds: number[];
}

export interface Catalog {
  drops: CatalogDrop[];
  garments: Record<number, Garment>;
  designs: Design[];
}

// Test looks, one per design of a drop: a black hoodie, a white tee and a red jacket.
const TEST_LOOKS: AvatarLook[] = [
  { kind: "hoodie", color: "#111111", accent: "#f2f2f2" },
  { kind: "tee", color: "#ededed", accent: "#111111" },
  { kind: "jacket", color: "#8f1d1d", accent: "#e6e6e6" },
];

const TEST_DESCRIPTION = "Prenda de prueba de la testnet. Todavía no es una pieza real de allka.";
const TEST_SIZES = ["S", "M", "L", "XL"];
const DESIGN_LETTERS = ["A", "B", "C"];

/** The title of the test drop with this number: "DROP 002". */
export function testDropTitle(id: number): string {
  return `DROP ${String(id).padStart(3, "0")}`;
}

/**
 * The test drops loaded with scripts/create-test-drop.ts, which follows the same rule: change both together.
 * The first drop has three garments of three designs (101 to 103). From the second on, a drop has two designs with
 * three garments each (for the second drop: 201 to 203 and 204 to 206).
 */
export function testCatalog(dropCount: number): Catalog {
  const drops: CatalogDrop[] = [];
  const garments: Record<number, Garment> = {};
  const designs: Design[] = [];
  for (let id = 1; id <= dropCount; id++) {
    const first = id * 100 + 1;
    const shapes =
      id === 1
        ? [0, 1, 2].map((i) => ({
            name: `Prenda de prueba ${first + i}`,
            contentHash: keccak256(toHex(`test garment ${first + i}`)),
            tokenIds: [first + i],
          }))
        : [0, 1].map((d) => ({
            name: `Diseño de prueba ${id}${DESIGN_LETTERS[d]}`,
            contentHash: keccak256(toHex(`test design ${id}${DESIGN_LETTERS[d]}`)),
            tokenIds: [0, 1, 2].map((i) => first + d * 3 + i),
          }));
    shapes.forEach((shape, d) => {
      const look = TEST_LOOKS[d % TEST_LOOKS.length];
      designs.push({ slug: `${id}${DESIGN_LETTERS[d].toLowerCase()}`, look, dropId: id, ...shape });
      for (const tokenId of shape.tokenIds) {
        garments[tokenId] = {
          tokenId,
          name: shape.name,
          description: TEST_DESCRIPTION,
          sizes: TEST_SIZES,
          look,
          contentHash: shape.contentHash,
        };
      }
    });
    drops.push({ id, title: testDropTitle(id), tokenIds: shapes.flatMap((shape) => shape.tokenIds) });
  }
  return { drops, garments, designs };
}

/** How many test drops the local network has: one, unless the tests say otherwise. */
const localDrops = Number(process.env.NEXT_PUBLIC_LOCAL_DROPS ?? "1");

const catalogs: Record<NetworkName, Catalog> = {
  // Drop 1 was loaded on 28/11/2026 (garments 101 to 103) and drop 2 on 06/12/2026 (designs 2A and 2B, garments
  // 201 to 206).
  testnet: testCatalog(2),
  local: testCatalog(Number.isInteger(localDrops) && localDrops >= 1 && localDrops <= 20 ? localDrops : 1),
};

export const catalog: Catalog = catalogs[network.name];

// An offer to buy a design names its garments as a range of numbers, from the lowest to the highest. A design with
// a gap in its numbers would make that range take in numbers that are not its own.
for (const design of catalog.designs) {
  const numbers = [...design.tokenIds].sort((a, b) => a - b);
  if (numbers.some((tokenId, i) => i > 0 && tokenId !== numbers[i - 1] + 1)) {
    throw new Error(`The garments of design "${design.slug}" must have consecutive numbers`);
  }
}

export function garmentOf(tokenId: number): Garment | undefined {
  return catalog.garments[tokenId];
}

export function dropOfGarment(tokenId: number): CatalogDrop | undefined {
  return catalog.drops.find((drop) => drop.tokenIds.includes(tokenId));
}

/** The design a garment belongs to. */
export function designOfGarment(tokenId: number): Design | undefined {
  return catalog.designs.find((design) => design.tokenIds.includes(tokenId));
}

/** The drop shown first: the most recent one. */
export function currentDrop(): CatalogDrop | undefined {
  return catalog.drops[catalog.drops.length - 1];
}
