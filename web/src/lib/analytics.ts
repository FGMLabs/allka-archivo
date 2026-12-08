import { ANALYTICS_CHANGE_EVENT, ANALYTICS_CHOICE_KEY, ANALYTICS_COOKIE_PREFIX, GA_MEASUREMENT_ID } from "@/config/analytics";
import { TOKEN_DECIMALS } from "@/config/network";

import { cleanParams } from "./analyticsClean";
import { cookieNames } from "./analyticsLoader";
import type { TextKey } from "./i18n";

/** One piece, as Google Analytics expects it in its shopping events. */
export interface TrackedItem {
  item_id: string;
  item_name: string;
  price: number;
}

interface Sale {
  currency: "USD";
  value: number;
  items: TrackedItem[];
}

type Nothing = Record<string, never>;

/**
 * Every event the site sends, with the only fields each may carry.
 * None of them is a wallet address, a nick or the hash of an operation, and none may be added.
 * A purchase does say which piece was bought. Each piece is unique and its purchase is public on the network, so
 * whoever reads the Analytics data can find the wallet that bought it: the notice tells the visitor so.
 */
export interface AnalyticsEvents {
  view_item: Sale;
  select_size: { item_id: string; size: string };
  wallet_connect_click: Nothing;
  wallet_connected: Nothing;
  network_switched: Nothing;
  test_tokens_claimed: Nothing;
  begin_checkout: Sale;
  add_payment_info: Sale;
  buy_click: { item_id: string };
  purchase: Sale & { transaction_id: string };
  /** The reason is the name of one of the site's own messages, never the text of an error. */
  checkout_error: { step: "approve" | "buy" | "wait"; reason: TextKey };
  /** From the fitting room, which piece. From the wardrobe only that it happened: those pieces are the wallet's own. */
  try_on: { piece: string; slot: string; origin: "fitting" | "store" } | { slot: string; origin: "wardrobe" };
  /** A tap on the link to a garment of the allka store, from the fitting room. */
  store_click: { piece: string };
  avatar_move: { move: string };
  photo_taken: Nothing;
  photo_share: { method: "share" | "download" };
  archive_tab: { tab: string };
  nick_saved: Nothing;
  language_change: { site_language: string };
}

type Gtag = (...args: unknown[]) => void;
type MeasuredWindow = Window & { gtag?: Gtag } & Record<string, unknown>;

const DISABLE_FLAG = `ga-disable-${GA_MEASUREMENT_ID}`;

/** True when Google's script was started on this page and the visitor has not said no. */
export function isMeasuring(): boolean {
  if (typeof window === "undefined") return false;
  const page = window as unknown as MeasuredWindow;
  return typeof page.gtag === "function" && page[DISABLE_FLAG] !== true;
}

/** Sends one event. Does nothing where the site does not measure, and never breaks the page. */
export function track<K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]): void {
  if (!isMeasuring()) return;
  try {
    (window as unknown as MeasuredWindow).gtag?.("event", name, cleanParams(params as Record<string, unknown>));
  } catch {
    // Measuring is never a reason for a purchase to fail.
  }
}

/** A price kept as whole units of the token (6 decimals), as a plain number of dollars. */
export function usdNumber(amount: bigint): number {
  return Number(amount) / 10 ** TOKEN_DECIMALS;
}

/** The fields of a shopping event for one piece. */
export function saleOf(tokenId: number, name: string | undefined, price: bigint): Sale {
  const value = usdNumber(price);
  return { currency: "USD", value, items: [{ item_id: String(tokenId), item_name: name ?? `#${tokenId}`, price: value }] };
}

/** An id for a purchase that says nothing about the wallet or the operation on the chain: the time and a random number. */
export function purchaseId(): string {
  return `t${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

export type AnalyticsChoice = "ok" | "off" | null;

/** The answer given on this page, for the browsers that cannot keep it for the next visit. */
let answered: AnalyticsChoice = null;

export function loadChoice(): AnalyticsChoice {
  if (answered) return answered;
  try {
    const saved = window.localStorage.getItem(ANALYTICS_CHOICE_KEY);
    return saved === "ok" || saved === "off" ? saved : null;
  } catch {
    return null;
  }
}

/** Stops the measuring on this page and forgets the two cookies Google's script kept for this site. */
function stopHere(): void {
  const page = window as unknown as MeasuredWindow;
  page[DISABLE_FLAG] = true;
  try {
    page.gtag?.("consent", "update", { analytics_storage: "denied" });
  } catch {
    // The flag above is what stops the sending.
  }
  for (const name of cookieNames(GA_MEASUREMENT_ID, ANALYTICS_COOKIE_PREFIX)) {
    const gone = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    try {
      document.cookie = gone;
      document.cookie = `${gone}; domain=${window.location.hostname}`;
    } catch {
      // A browser without cookies has none to forget.
    }
  }
}

/** Keeps the visitor's choice. "off" stops the measuring at once and for the next visits. */
export function saveChoice(choice: "ok" | "off"): void {
  answered = choice;
  try {
    window.localStorage.setItem(ANALYTICS_CHOICE_KEY, choice);
  } catch {
    // Not remembered for the next visit; it still applies to this one.
  }
  if (choice === "off") stopHere();
  window.dispatchEvent(new Event(ANALYTICS_CHANGE_EVENT));
}

/** Tells a component when the choice changes: from the notice, from the footer or from another tab of this site. */
export function onChoiceChange(listener: () => void): () => void {
  const fromAnotherTab = (event: StorageEvent) => {
    if (event.key !== ANALYTICS_CHOICE_KEY) return;
    if (event.newValue === "off") {
      answered = "off";
      stopHere();
    }
    listener();
  };
  window.addEventListener(ANALYTICS_CHANGE_EVENT, listener);
  window.addEventListener("storage", fromAnotherTab);
  return () => {
    window.removeEventListener(ANALYTICS_CHANGE_EVENT, listener);
    window.removeEventListener("storage", fromAnotherTab);
  };
}
