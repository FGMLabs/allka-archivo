import { wearableById, type Outfit } from "@/catalog/fittingRoom";

/**
 * What the profile keeps on this phone for now, per wallet: the nick and what the avatar wears. When accounts
 * with email exist, this moves to the account. Every read is checked, because anything can be in the browser storage.
 */
const NICK_KEY = "allka-archivo-nick-";
const OUTFIT_KEY = "allka-archivo-outfit-";

/** 3 to 20 characters: letters (with accents and ñ), numbers, dot or underscore. */
export const NICK_PATTERN = /^[\p{L}\p{N}._]{3,20}$/u;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Without storage the profile still works for this visit.
  }
}

export function loadNick(address: string): string | null {
  const nick = read(NICK_KEY + address.toLowerCase());
  return nick && NICK_PATTERN.test(nick) ? nick : null;
}

export function saveNick(address: string, nick: string) {
  if (NICK_PATTERN.test(nick)) write(NICK_KEY + address.toLowerCase(), nick);
}

/** The outfit for a wallet, or for a visitor without one ("guest"). Unknown pieces and colors are dropped. */
export function loadOutfit(owner: string): Outfit {
  const raw = read(OUTFIT_KEY + owner.toLowerCase());
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null) return {};
  const outfit: Outfit = {};
  for (const slot of ["top", "bottom", "accessory"] as const) {
    const entry = (parsed as Record<string, unknown>)[slot];
    if (typeof entry !== "object" || entry === null) continue;
    const { id, color } = entry as { id?: unknown; color?: unknown };
    const wearable = typeof id === "string" ? wearableById(id) : undefined;
    if (!wearable || wearable.slot !== slot) continue;
    const index = typeof color === "number" && Number.isInteger(color) && color >= 0 && color < wearable.colors.length ? color : 0;
    outfit[slot] = { id: wearable.id, color: index };
  }
  return outfit;
}

/** Whether this phone has ever saved an outfit for this owner, even an empty one (everything taken off). */
export function hasOutfit(owner: string): boolean {
  return read(OUTFIT_KEY + owner.toLowerCase()) !== null;
}

export function clearOutfit(owner: string) {
  write(OUTFIT_KEY + owner.toLowerCase(), null);
}

export function saveOutfit(owner: string, outfit: Outfit) {
  write(OUTFIT_KEY + owner.toLowerCase(), JSON.stringify(outfit));
}
