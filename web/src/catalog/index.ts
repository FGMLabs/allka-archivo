import { keccak256, toHex, type Hex } from "viem";

import { network, type NetworkName } from "@/config/network";

/**
 * The catalog: what the blockchain does not keep. Names, descriptions, photos and sizes of each garment, and which
 * garments each drop has. Price, opening time, whether a garment was sold and who holds it always come from the
 * contracts. In phase 4 this moves to the server's database and is loaded from the administration panel.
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

export interface CatalogDrop {
  id: number;
  title: string;
  tokenIds: number[];
}

interface Catalog {
  drops: CatalogDrop[];
  garments: Record<number, Garment>;
}

// Test looks, one per garment of a drop: a black hoodie, a white tee and a red jacket.
const TEST_LOOKS: AvatarLook[] = [
  { kind: "hoodie", color: "#111111", accent: "#f2f2f2" },
  { kind: "tee", color: "#ededed", accent: "#111111" },
  { kind: "jacket", color: "#8f1d1d", accent: "#e6e6e6" },
];

/** The garments of the test drops loaded with scripts/create-test-drop.ts, which use this fingerprint. */
function testGarment(tokenId: number): Garment {
  return {
    tokenId,
    name: `Prenda de prueba ${tokenId}`,
    description: "Prenda de prueba de la testnet. Todavía no es una pieza real de allka.",
    sizes: ["S", "M", "L", "XL"],
    look: TEST_LOOKS[(tokenId - 1) % 100 % TEST_LOOKS.length],
    contentHash: keccak256(toHex(`test garment ${tokenId}`)),
  };
}

function testCatalog(dropCount: number): Catalog {
  const drops: CatalogDrop[] = [];
  const garments: Record<number, Garment> = {};
  for (let id = 1; id <= dropCount; id++) {
    const tokenIds = [1, 2, 3].map((i) => id * 100 + i);
    drops.push({ id, title: `DROP ${String(id).padStart(3, "0")}`, tokenIds });
    for (const tokenId of tokenIds) garments[tokenId] = testGarment(tokenId);
  }
  return { drops, garments };
}

const catalogs: Record<NetworkName, Catalog> = {
  // Drop 1 was loaded on 28/11/2026 (garments 101 to 103).
  testnet: testCatalog(1),
  local: testCatalog(1),
};

export const catalog: Catalog = catalogs[network.name];

export function garmentOf(tokenId: number): Garment | undefined {
  return catalog.garments[tokenId];
}

export function dropOfGarment(tokenId: number): CatalogDrop | undefined {
  return catalog.drops.find((drop) => drop.tokenIds.includes(tokenId));
}

/** The drop shown first: the most recent one. */
export function currentDrop(): CatalogDrop | undefined {
  return catalog.drops[catalog.drops.length - 1];
}
