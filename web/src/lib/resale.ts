import type { Address } from "viem";

/**
 * What the resale pages show, whether it was read from the market contract or is the sample of the preview.
 * The pages never show a wallet address: they only say which listing or offer is the visitor's own.
 */

/** A garment on sale: its holder asks a price for it. Only listings that can be taken now are shown. */
export interface Ask {
  tokenId: number;
  /** What the buyer pays, in token units. */
  price: bigint;
  /** Last moment at which it can be taken, in seconds since 1970. */
  expiresAt: number;
  /** Storage fee the garment owes now. Whoever requests the garment pays it then. */
  storageFee: bigint;
  mine: boolean;
}

/** An offer to buy one garment of a design, whichever it is. */
export interface Offer {
  /** Who made it. The pages never show it: a holder's wallet needs it to take the offer. */
  bidder: Address;
  price: bigint;
  expiresAt: number;
  /** The most storage fee the garment may owe for this offer to take it. */
  maxStorageFee: bigint;
  mine: boolean;
  /** Whether the bidder has the price and has approved the market to take it: only then can it be taken. */
  ready: boolean;
  /** Why the visitor's own offer cannot be taken now. */
  missing?: "balance" | "allowance";
}

/** A garment of the design that the visitor holds. */
export interface Holding {
  tokenId: number;
  storageFee: bigint;
  /** Whether the market already has the holder's permission to deliver this garment. */
  approved: boolean;
  ask?: Ask;
}

/** The resale of one design, as the visitor sees it. */
export interface DesignBook {
  /** Listings that can be taken now, cheapest first. */
  asks: Ask[];
  /** Offers that can be taken now, highest first. The visitor's own is in `myOffer`, ready or not. */
  offers: Offer[];
  myOffer?: Offer;
  holdings: Holding[];
  /** Lowest price a listing or an offer can have. */
  minPrice: bigint;
  /** The most storage fee a garment of this design can ever owe. Zero if its storage is free. */
  storageCeiling: bigint;
  /** Purchases and resales are paused for a moment. */
  paused: boolean;
}

/** Shares of every resale, fixed in contracts/Mercado.sol as ROYALTY_BPS and FEE_BPS: hundredths of a percent. */
export const ROYALTY_BPS = 300n;
export const FEE_BPS = 200n;
const BPS = 10_000n;

/** Longest a listing or an offer can stay open, as in the contract: 30 days. */
export const MAX_DAYS = 30;
export const DURATIONS = [7, 15, MAX_DAYS] as const;

/** How the price of a resale is split. Both shares round down, in favour of the seller, as in the contract. */
export function splitOf(price: bigint): { seller: bigint; royalty: bigint; fee: bigint } {
  const royalty = (price * ROYALTY_BPS) / BPS;
  const fee = (price * FEE_BPS) / BPS;
  return { seller: price - royalty - fee, royalty, fee };
}

/** One dollar in token units: the payment token has 6 decimals (TOKEN_DECIMALS in src/config/network.ts). */
const DOLLAR = 1_000_000n;

/**
 * A price as somebody typed it ("120") in token units, or null if it is not a price. Whole dollars only: that way
 * the 3% and the 2% of the price are always whole cents, and nobody has to read thousandths of a dollar.
 */
export function parsePrice(text: string): bigint | null {
  const clean = text.trim();
  if (!/^[0-9]{1,9}$/.test(clean)) return null;
  const price = BigInt(clean) * DOLLAR;
  return price > 0n ? price : null;
}

/** "12 d", "5 h" or "20 min" until `target` (seconds since 1970); "0 min" once it passed. */
export function timeLeft(target: number, now: number): string {
  const rest = Math.max(0, target - now);
  if (rest >= 2 * 86400) return `${Math.floor(rest / 86400)} d`;
  if (rest >= 2 * 3600) return `${Math.floor(rest / 3600)} h`;
  return `${Math.floor(rest / 60)} min`;
}

/** The cheapest listing somebody else made: the one "buy now" takes. */
export function cheapestFor(book: DesignBook): Ask | undefined {
  return book.asks.find((ask) => !ask.mine);
}

/** The best offer a holder can take now for this garment: the highest one that accepts its storage fee. */
export function bestOfferFor(book: DesignBook, holding: Holding): Offer | undefined {
  return book.offers.find((offer) => offer.maxStorageFee >= holding.storageFee);
}
