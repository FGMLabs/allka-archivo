/** What the contracts say about a garment, as the site reads it. */
export interface OnChainGarment {
  /** The last drop it was put in; 0 if it never was. */
  dropId: number;
  price: bigint;
  sold: boolean;
  contentHash: `0x${string}`;
  /** Whether an NFT ever had this number (bought, possibly claimed since). */
  used: boolean;
}

export interface OnChainDrop {
  earlyStart: number;
  publicStart: number;
  closed: boolean;
  earlyRoot: `0x${string}`;
  /** Storage rules every garment bought in this drop gets: free seconds, then a fee every 30 days, up to a ceiling. */
  freePeriod: number;
  feePerPeriod: bigint;
  maxFee: bigint;
}

export type SaleStatus =
  | { kind: "notListed" }
  | { kind: "sold" }
  | { kind: "closed" }
  | { kind: "upcoming"; opensAt: number }
  | { kind: "early"; publicAt: number }
  | { kind: "open" }
  | { kind: "paused" };

/**
 * Whether a garment can be bought now, and if not, why. `now` is in seconds since 1970. `paused` is whether the NFT
 * contract is paused, which stops every purchase. Follows the checks of `Venta.buy`.
 */
export function saleStatus(
  garment: OnChainGarment,
  drop: OnChainDrop | undefined,
  now: number,
  paused: boolean,
): SaleStatus {
  if (garment.sold || garment.used) return { kind: "sold" };
  if (garment.dropId === 0 || !drop) return { kind: "notListed" };
  if (drop.closed) return { kind: "closed" };
  if (now < drop.earlyStart) return { kind: "upcoming", opensAt: drop.earlyStart };
  if (paused) return { kind: "paused" };
  if (now < drop.publicStart) return { kind: "early", publicAt: drop.publicStart };
  return { kind: "open" };
}
