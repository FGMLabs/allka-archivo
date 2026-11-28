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
}

export type SaleStatus =
  | { kind: "notListed" }
  | { kind: "sold" }
  | { kind: "closed" }
  | { kind: "upcoming"; opensAt: number }
  | { kind: "early"; publicAt: number }
  | { kind: "open" };

/** Whether a garment can be bought now, and if not, why. `now` is in seconds since 1970. */
export function saleStatus(garment: OnChainGarment, drop: OnChainDrop | undefined, now: number): SaleStatus {
  if (garment.sold || garment.used) return { kind: "sold" };
  if (garment.dropId === 0 || !drop) return { kind: "notListed" };
  if (drop.closed) return { kind: "closed" };
  if (now < drop.earlyStart) return { kind: "upcoming", opensAt: drop.earlyStart };
  if (now < drop.publicStart) return { kind: "early", publicAt: drop.publicStart };
  return { kind: "open" };
}
