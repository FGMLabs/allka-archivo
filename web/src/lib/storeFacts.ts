import { cacheLife } from "next/cache";

import {
  factsFromPage,
  STORE_ORIGIN,
  STORE_PIECE_IDS,
  STORE_PIECES,
  type StoreFacts,
  type StorePieceId,
  withFallbacks,
} from "@/catalog/store";

/** How long the server waits for one page of the store before showing the values kept in the catalog. */
const STORE_TIMEOUT_MS = 8_000;
/** A product page of the store weighs about 120 kB; anything far bigger is not read. */
const MAX_PAGE_CHARS = 3_000_000;

/**
 * Name, photos and price of every store garment of the fitting room, read from the public page of each garment in
 * allka.com.ar: the structured data the page carries for search engines (schema.org Product, in JSON-LD). No key of
 * Tienda Nube or of the store is used. The server reads the pages, at most once an hour, and the page keeps the
 * answer: visitors' phones only load the photos, from the store's image server.
 *
 * If a page cannot be read, that garment shows the values kept in the catalog, the server says so in the project's
 * logs in Vercel ("store page not used"), and it tries again within minutes.
 */
export async function storeFacts(): Promise<Record<StorePieceId, StoreFacts>> {
  "use cache";
  const read = await Promise.all(STORE_PIECE_IDS.map((id) => readStorePage(STORE_PIECES[id].slug)));
  const { facts, missing } = withFallbacks(read.map((result) => result.facts));
  if (missing.length === 0) cacheLife("hours");
  else cacheLife("minutes");
  read.forEach((result, index) => {
    if (result.problem) console.warn(`store page not used: ${STORE_PIECES[STORE_PIECE_IDS[index]].slug}: ${result.problem}`);
  });
  return facts;
}

async function readStorePage(slug: string): Promise<{ facts?: StoreFacts; problem?: string }> {
  try {
    const response = await fetch(`${STORE_ORIGIN}/productos/${slug}`, {
      signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
      headers: { accept: "text/html" },
    });
    if (!response.ok) return { problem: `status ${response.status}` };
    // A garment that was renamed or removed may lead to another page: only its own page counts.
    const landed = new URL(response.url || `${STORE_ORIGIN}/productos/${slug}`);
    if (landed.origin !== STORE_ORIGIN || landed.pathname.replace(/\/$/, "") !== `/productos/${slug}`) {
      return { problem: `moved to ${landed.origin}${landed.pathname}` };
    }
    if (Number(response.headers.get("content-length") ?? 0) > MAX_PAGE_CHARS) return { problem: "page too big" };
    const html = await response.text();
    if (html.length > MAX_PAGE_CHARS) return { problem: "page too big" };
    const facts = factsFromPage(html);
    return facts ? { facts } : { problem: "no single product with a name, store photos and a price in pesos" };
  } catch (error) {
    return { problem: error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 120) : "failed" };
  }
}
