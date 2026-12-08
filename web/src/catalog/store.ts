/**
 * Garments of allka.com.ar that anyone can try on the doll in the fitting room. They are sold in the allka store,
 * not here: they are not pieces of Allka Archivo and have no NFT.
 *
 * What the doll wears (shape, colors, print) is set by hand below. Name, photo and price come from the public page of
 * each garment in the store (see src/lib/storeFacts.ts); the values below are the ones read on 08/12/2026 and are only
 * shown when the store cannot be read.
 */

const MAX_NAME = 80;
const MAX_PHOTOS = 12;
const MAX_PRICE_PESOS = 100_000_000;

/** The store, as the links and the facts read from it use it. */
export const STORE_ORIGIN = "https://allka.com.ar";

/** The only place a photo of the store can come from: the image server of the allka store in Tienda Nube. */
export const STORE_PHOTO_PREFIX = "https://acdn-us.mitiendanube.com/stores/005/636/186/products/";

/** The owner's rule for showing store prices here: pesos to dollars at 1500 pesos a dollar. */
export const PESOS_PER_DOLLAR = 1500;

/** Tells where a visit to the store came from, so the store's own Analytics can count the sales it brings. */
export const STORE_LINK_TAGS = "utm_source=allka_archivo&utm_medium=probador";

/** What is shown of a store garment: always read from the store, with the values below when it cannot be read. */
export interface StoreFacts {
  name: string;
  /** Every photo of the garment, the first one being the main one. */
  photos: string[];
  /** The list price in the store, in pesos. */
  pricePesos: number;
  inStock: boolean;
}

export interface StorePiece {
  /** The garment's address in the store: https://allka.com.ar/productos/<slug>. */
  slug: string;
  /** As read from the store on 08/12/2026. */
  fallback: StoreFacts;
}

/** The link of a store garment, tagged so the store can tell the visit came from here. */
export function storeLinkOf(slug: string): string {
  return `${STORE_ORIGIN}/productos/${slug}?${STORE_LINK_TAGS}`;
}

/** The store price in whole dollars, at the owner's rate. */
export function dollarsOf(pricePesos: number): number {
  return Math.round(pricePesos / PESOS_PER_DOLLAR);
}

/**
 * The photo of a color: the first one whose file name has the color's word (the store names some photos after their
 * color, like "short-azul"), or else the main one.
 */
export function photoFor(photos: string[], word?: string): string | undefined {
  if (word) {
    const match = photos.find((photo) => photo.slice(STORE_PHOTO_PREFIX.length).includes(word));
    if (match) return match;
  }
  return photos[0];
}

/**
 * A smaller copy of a photo for the cards of the fitting room. The store's image server keeps every photo in several
 * widths, named by the end of the file: "-1024-1024.jpg" is the big one and "-480-0.jpg" one 480 pixels wide.
 */
export function smallPhoto(photo: string): string {
  return photo.replace(/-1024-1024\.(jpg|jpeg|png|webp)$/, "-480-0.$1");
}

const photo = (file: string) => `${STORE_PHOTO_PREFIX}${file}-1024-1024.jpg`;

export const STORE_PIECES = {
  brbRemera: {
    slug: "remera-brb-177av",
    fallback: {
      name: 'REMERA "BRB"',
      photos: [
        photo("nueva-coleccion-fotos-web-01-d279915e6367aff76a17946757944851"),
        photo("remera-azul-c509b8f1738e8544a117950119370774"),
      ],
      pricePesos: 38_200,
      inStock: true,
    },
  },
  brbShort: {
    slug: "short-brb-t46jq",
    fallback: {
      name: 'SHORT "BRB"',
      photos: [
        photo("nueva-coleccion-fotos-web-06-5d6d1f4ab372ea986517946758784994"),
        photo("short-azul-f9f7ffdf29383911c817950119023133"),
      ],
      pricePesos: 68_000,
      inStock: true,
    },
  },
  mydawgRemera: {
    slug: "remera-colexxion-mydawg-1hp8r",
    fallback: {
      name: 'REMERA "MYDAWG"',
      photos: [
        photo("remeras-mydawg-02-ddaf8b12f7394c6d6317908175107747"),
        photo("remeras-mydawg-01-94dec719d8d602f0ab17908175096164"),
      ],
      pricePesos: 30_000,
      inStock: true,
    },
  },
  mydawgShort: {
    slug: "short-colexxion-mydawg-iccmv",
    fallback: {
      name: 'SHORT COLEXXION "MYDAWG"',
      photos: [photo("bermuda-mydawg-f54e67c02064a0bae517908176328214")],
      pricePesos: 68_000,
      inStock: true,
    },
  },
  nuaBackpack: {
    slug: "backpack-n-u-a-dark-version-1mb0f",
    fallback: {
      name: 'BACKPACK "N.U.A" - DARK VERSION',
      photos: [photo("backpack-negra-728aea8d950b9d907317908923910851")],
      pricePesos: 120_000,
      inStock: true,
    },
  },
} satisfies Record<string, StorePiece>;

export type StorePieceId = keyof typeof STORE_PIECES;

export const STORE_PIECE_IDS = Object.keys(STORE_PIECES) as StorePieceId[];

/**
 * Reads the facts of a garment from the HTML of its store page. Everything in the page is someone else's text: only a
 * name, photos from the store's own image server and a price are taken, each checked, and the rest is ignored.
 */
export function factsFromPage(html: string): StoreFacts | undefined {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, json] of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    const facts = factsFromProduct(data);
    if (facts) return facts;
  }
  return undefined;
}

export function factsFromProduct(data: unknown): StoreFacts | undefined {
  if (!isRecord(data) || data["@type"] !== "Product") return undefined;

  const name = typeof data.name === "string" ? cleanName(data.name) : "";
  if (!name) return undefined;

  const images = Array.isArray(data.image) ? data.image : [data.image];
  const photos = images
    .filter((image): image is string => typeof image === "string")
    .filter((image) => image.startsWith(STORE_PHOTO_PREFIX) && /^[\w./:-]+$/.test(image))
    .slice(0, MAX_PHOTOS);
  if (photos.length === 0) return undefined;

  const offers = isRecord(data.offers) ? data.offers : undefined;
  if (!offers || offers.priceCurrency !== "ARS") return undefined;
  const price = Number(offers.lowPrice ?? offers.price);
  if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE_PESOS) return undefined;

  return {
    name,
    photos,
    pricePesos: Math.round(price),
    inStock: offers.availability === "https://schema.org/InStock",
  };
}

function cleanName(text: string): string {
  // Control characters and runs of spaces out; React shows the rest as plain text.
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
