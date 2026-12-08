import { cacheLife } from "next/cache";

import {
  factsFromPage,
  STORE_ORIGIN,
  STORE_PIECE_IDS,
  STORE_PIECES,
  type StoreFacts,
  type StorePieceId,
} from "@/catalog/store";

/** How long the server waits for one page of the store before showing the values kept in the catalog. */
const STORE_TIMEOUT_MS = 8_000;

/**
 * Name, photos and price of every store garment of the fitting room, read from the public page of each garment in
 * allka.com.ar: the structured data the page carries for search engines (schema.org Product, in JSON-LD). No key of
 * Tienda Nube or of the store is used, and visitors never read the store: the server does, at most once an hour, and
 * the page keeps the answer. If a page cannot be read, that garment shows the values kept in the catalog, and the
 * server tries again within minutes.
 */
export async function storeFacts(): Promise<Record<StorePieceId, StoreFacts>> {
  "use cache";
  const read = await Promise.all(STORE_PIECE_IDS.map((id) => readStorePage(STORE_PIECES[id].slug)));
  if (read.every((facts) => facts !== undefined)) cacheLife("hours");
  else cacheLife("minutes");
  return Object.fromEntries(
    STORE_PIECE_IDS.map((id, index) => [id, read[index] ?? STORE_PIECES[id].fallback]),
  ) as Record<StorePieceId, StoreFacts>;
}

async function readStorePage(slug: string): Promise<StoreFacts | undefined> {
  try {
    const response = await fetch(`${STORE_ORIGIN}/productos/${slug}`, {
      signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
      headers: { accept: "text/html" },
    });
    if (!response.ok) return undefined;
    return factsFromPage(await response.text());
  } catch {
    return undefined;
  }
}
