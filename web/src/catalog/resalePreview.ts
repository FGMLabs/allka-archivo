import { keccak256, toHex } from "viem";

import { numbersOf, type DesignBook } from "@/lib/resale";

import { testCatalog, testDropTitle, type Design } from "./index";

/**
 * Sample data for the resale pages, shown where the market with offers is not deployed yet (see `resale` in
 * src/config/network.ts). It is there so that the pages can be looked at; nothing in it is on the network and nothing
 * can be signed from it. Once the market is deployed on the test network, this file goes away.
 */

/** The two designs of a second test drop, as scripts/create-test-drop.ts would load them. */
export const previewDesigns: Design[] = testCatalog(2).designs.filter((design) => design.dropId === 2);

export const previewDropTitle = testDropTitle(2);

/** The preview can be seen as a visitor or as somebody who holds a garment of each design. */
export type PreviewRole = "visitor" | "holder";

const DAY = 86_400;
const usd = (dollars: number) => BigInt(Math.round(dollars * 100)) * 10_000n;
/** A made-up account for each sample offer: nobody holds it. */
const nobody = (text: string) => `0x${keccak256(toHex(`sample offer ${text}`)).slice(26)}` as const;

/** The sample resale of a design, opened at the moment `now` (seconds since 1970). */
export function previewBook(design: Design, role: PreviewRole, now: number): DesignBook {
  const [first, second, third] = design.tokenIds;
  // Half a day over, so that "ends in 12 d" does not turn into "11 d" a second after the page opens.
  const inDays = (days: number) => now + days * DAY + DAY / 2;
  const numbers = numbersOf(design.tokenIds);
  const base = {
    minPrice: usd(1),
    storageCeiling: usd(3),
    paused: false,
    // As a holder, the visitor has the second garment of each design, not listed yet.
    holdings: role === "holder" ? [{ tokenId: second, storageFee: 0n, storageCeiling: usd(3), approved: true }] : [],
  };
  const offer = (name: string, dollars: number, days: number) => ({
    bidder: nobody(name),
    price: usd(dollars),
    expiresAt: inDays(days),
    maxStorageFee: usd(3),
    firstTokenId: numbers.first,
    lastTokenId: numbers.last,
    mine: false,
    ready: true,
  });
  if (design.slug !== previewDesigns[0].slug) {
    // A design nobody is selling: one offer waits for a holder to take it.
    return { ...base, asks: [], offers: [offer("b1", 60, 9)] };
  }
  return {
    ...base,
    asks: [
      { tokenId: third, price: usd(120), expiresAt: inDays(12), storageFee: 0n, mine: false },
      { tokenId: first, price: usd(150), expiresAt: inDays(27), storageFee: usd(1), mine: false },
    ],
    offers: [offer("a1", 95, 3), offer("a2", 80, 20)],
  };
}
