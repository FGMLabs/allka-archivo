/**
 * The last check before anything is handed to Google Analytics. Whatever the caller passed, only short plain values
 * go through, and nothing that looks like a wallet, a contract or an operation hash.
 * No imports here on purpose: the tests load this file on its own.
 */

/**
 * A "0x" followed by hexadecimal at the start of a word, or a long run of hexadecimal anywhere.
 * "At the start of a word" lets a measure like "30x180cm" through.
 */
const HEX_RUN = /(^|[^0-9a-z])0x[0-9a-f]{4,}|[0-9a-f]{24,}/i;
const MAX_TEXT = 80;
/** No count or price of this site comes near this; a bigger number could be a wallet written as a number. */
const MAX_NUMBER = 1e12;
const MAX_ITEMS = 10;

export type CleanValue = string | number | boolean;

export function cleanValue(value: unknown): CleanValue | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) && Math.abs(value) <= MAX_NUMBER ? value : undefined;
  if (typeof value === "string") return value.length <= MAX_TEXT && !HEX_RUN.test(value) ? value : undefined;
  return undefined;
}

function cleanFlat(params: Record<string, unknown>): Record<string, CleanValue> {
  const out: Record<string, CleanValue> = {};
  for (const [key, value] of Object.entries(params)) {
    const cleaned = cleanValue(value);
    if (cleaned !== undefined && cleanValue(key) !== undefined) out[key] = cleaned;
  }
  return out;
}

/** Plain values stay; "items" may be a short list of plain objects; everything else is dropped. */
export function cleanParams(params: Record<string, unknown>): Record<string, CleanValue | Record<string, CleanValue>[]> {
  const out: Record<string, CleanValue | Record<string, CleanValue>[]> = cleanFlat(params);
  const items = params.items;
  if (Array.isArray(items)) {
    out.items = items
      .slice(0, MAX_ITEMS)
      .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null && !Array.isArray(item))
      .map(cleanFlat);
  }
  return out;
}
