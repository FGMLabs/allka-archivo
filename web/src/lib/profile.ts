/**
 * What the profile keeps on this phone for now, per wallet: the nick and the piece the avatar wears. When accounts
 * with email exist, this moves to the account. Every read is checked, because anything can be in the browser storage.
 */
const NICK_KEY = "allka-archivo-nick-";
const WORN_KEY = "allka-archivo-worn-";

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

export function loadWorn(address: string): number | null {
  const value = read(WORN_KEY + address.toLowerCase());
  return value && /^[1-9][0-9]{0,8}$/.test(value) ? Number(value) : null;
}

export function saveWorn(address: string, tokenId: number | null) {
  write(WORN_KEY + address.toLowerCase(), tokenId === null ? null : String(tokenId));
}
