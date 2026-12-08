import { formatUnits } from "viem";

import { TOKEN_DECIMALS } from "@/config/network";

/**
 * 5000000 -> "5", 5250000 -> "5,25", 5500000 -> "5,50", 5000001 -> "5,000001": cents with their two digits, and
 * every decimal the token has, never rounded.
 */
export function formatUsd(amount: bigint, language: "es" | "en" = "es"): string {
  const value = Number(formatUnits(amount, TOKEN_DECIMALS));
  return value.toLocaleString(language === "es" ? "es-AR" : "en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: TOKEN_DECIMALS,
  });
}

/** "US$ 120" with a space that does not break: the currency and its number never end up on two lines. */
export function formatPrice(amount: bigint, language: "es" | "en" = "es"): string {
  return `US$\u00a0${formatUsd(amount, language)}`;
}

/** Whole days in a number of seconds, rounded down: 2592000 -> 30. */
export function days(seconds: number): number {
  return Math.floor(seconds / 86400);
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** "02:14:33" or "3 d 04:00:00" until `target` (seconds since 1970). */
export function countdown(target: number, now: number): string {
  let rest = Math.max(0, Math.floor(target - now));
  const days = Math.floor(rest / 86400);
  rest -= days * 86400;
  const hh = String(Math.floor(rest / 3600)).padStart(2, "0");
  const mm = String(Math.floor((rest % 3600) / 60)).padStart(2, "0");
  const ss = String(rest % 60).padStart(2, "0");
  return days > 0 ? `${days} d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}
