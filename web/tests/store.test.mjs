// The store garments of the fitting room: what is read from a store page, what is refused, the price in dollars and
// the link to the store. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  dollarsOf,
  factsFromPage,
  factsFromProduct,
  photoFor,
  smallPhoto,
  STORE_PHOTO_PREFIX,
  STORE_PIECE_IDS,
  STORE_PIECES,
  storeLinkOf,
  withFallbacks,
} from "../src/catalog/store.ts";

const PHOTO = `${STORE_PHOTO_PREFIX}nueva-coleccion-fotos-web-06-5d6d1f4ab372ea986517946758784994-1024-1024.jpg`;
const BLUE = `${STORE_PHOTO_PREFIX}short-azul-f9f7ffdf29383911c817950119023133-1024-1024.jpg`;

/** A product as the store's pages carry it for search engines (shape seen on allka.com.ar on 08/12/2026). */
const product = (overrides = {}) => ({
  "@context": "https://schema.org",
  "@type": "Product",
  name: 'SHORT "BRB"',
  image: [PHOTO, BLUE],
  description: "…",
  brand: { "@type": "Brand", name: "ALLKA" },
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "ARS",
    lowPrice: 68000,
    highPrice: 68000,
    availability: "https://schema.org/InStock",
  },
  ...overrides,
});

const page = (data) =>
  `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head><body>…</body></html>`;

test("a store page gives the name, the photos, the price in pesos and whether there is stock", () => {
  assert.deepEqual(factsFromPage(page(product())), {
    name: 'SHORT "BRB"',
    photos: [PHOTO, BLUE],
    pricePesos: 68000,
    inStock: true,
  });
});

test("a garment out of stock is still read, and says so", () => {
  const facts = factsFromProduct(
    product({ offers: { priceCurrency: "ARS", lowPrice: 1, availability: "https://schema.org/OutOfStock" } }),
  );
  assert.equal(facts?.inStock, false);
});

test("photos that are not from the store's image server are left out, and with none the page is not used", () => {
  const facts = factsFromProduct(product({ image: ["https://evil.example/x.jpg", PHOTO, "javascript:alert(1)"] }));
  assert.deepEqual(facts?.photos, [PHOTO]);
  assert.equal(factsFromProduct(product({ image: ["https://evil.example/x.jpg"] })), undefined);
  assert.equal(factsFromProduct(product({ image: [`${PHOTO}" onerror="x`] })), undefined);
});

test("a price that is not in pesos, not a number, zero or absurd is refused", () => {
  for (const offers of [
    { priceCurrency: "USD", lowPrice: 45 },
    { priceCurrency: "ARS", lowPrice: "mucho" },
    { priceCurrency: "ARS", lowPrice: 0 },
    { priceCurrency: "ARS", lowPrice: -5 },
    { priceCurrency: "ARS", lowPrice: 1e12 },
  ]) {
    assert.equal(factsFromProduct(product({ offers })), undefined, JSON.stringify(offers));
  }
});

test("a page with no product, a broken block or no name gives nothing", () => {
  assert.equal(factsFromPage("<html><body>no data</body></html>"), undefined);
  assert.equal(factsFromPage('<script type="application/ld+json">{not json</script>'), undefined);
  assert.equal(factsFromPage(page({ "@type": "Organization", name: "ALLKA" })), undefined);
  assert.equal(factsFromProduct(product({ name: "   " })), undefined);
});

test("the product is found after other blocks of the page", () => {
  const html =
    `<script type="application/ld+json">{"@type":"BreadcrumbList"}</script>` +
    `<script type='application/ld+json'>${JSON.stringify(product())}</script>`;
  assert.equal(factsFromPage(html)?.name, 'SHORT "BRB"');
});

test("a page with two products is not used: it would not be known which one is the garment", () => {
  const html = page(product()) + page(product({ name: "OTRA PRENDA" }));
  assert.equal(factsFromPage(html), undefined);
  assert.equal(factsFromPage(page([product(), product({ name: "OTRA" })])), undefined);
  assert.equal(factsFromPage(page({ "@graph": [product(), { "@type": "WebPage", mainEntity: product() }] })), undefined);
});

test("the product is also found inside a list, a @graph or as the main entity of the page", () => {
  assert.equal(factsFromPage(page([{ "@type": "WebSite" }, product()]))?.name, 'SHORT "BRB"');
  assert.equal(factsFromPage(page({ "@graph": [{ "@type": "WebPage" }, product()] }))?.name, 'SHORT "BRB"');
  assert.equal(factsFromPage(page({ "@type": "WebPage", mainEntity: product() }))?.name, 'SHORT "BRB"');
  assert.equal(factsFromPage(page(product({ "@type": ["Product", "Thing"] })))?.name, 'SHORT "BRB"');
});

test("stock is read with or without https and without the schema.org address", () => {
  for (const availability of ["https://schema.org/InStock", "http://schema.org/InStock", "InStock"]) {
    assert.equal(factsFromProduct(product({ offers: { priceCurrency: "ARS", lowPrice: 1, availability } }))?.inStock, true);
  }
  for (const availability of ["https://schema.org/OutOfStock", "https://schema.org/InStockX", "", undefined]) {
    assert.equal(factsFromProduct(product({ offers: { priceCurrency: "ARS", lowPrice: 1, availability } }))?.inStock, false);
  }
});

test("a photo path that climbs out of the store's folder is left out", () => {
  const climbing = `${STORE_PHOTO_PREFIX}../../../006/000/111/products/x-1024-1024.jpg`;
  assert.deepEqual(factsFromProduct(product({ image: [climbing, PHOTO] }))?.photos, [PHOTO]);
});

test("garments that could not be read show the catalog's values, and are named", () => {
  const read = factsFromProduct(product());
  const result = withFallbacks(STORE_PIECE_IDS.map((_, index) => (index === 1 ? read : undefined)));
  assert.deepEqual(result.facts[STORE_PIECE_IDS[1]], read);
  assert.deepEqual(result.facts[STORE_PIECE_IDS[0]], STORE_PIECES[STORE_PIECE_IDS[0]].fallback);
  assert.deepEqual(result.missing, STORE_PIECE_IDS.filter((_, index) => index !== 1));
  assert.deepEqual(withFallbacks(STORE_PIECE_IDS.map(() => read)).missing, []);
});

test("names are cut short and lose control characters", () => {
  const facts = factsFromProduct(product({ name: `REMERA\u0000\n  "BRB"${"x".repeat(200)}` }));
  assert.equal(facts?.name.startsWith('REMERA "BRB"'), true);
  assert.equal(facts?.name.length, 80);
});

test("store prices are shown in whole dollars at 1500 pesos a dollar", () => {
  assert.equal(dollarsOf(38_200), 25);
  assert.equal(dollarsOf(68_000), 45);
  assert.equal(dollarsOf(120_000), 80);
});

test("the link to the store goes to the garment's page and says it came from the fitting room", () => {
  const link = new URL(storeLinkOf("short-brb-t46jq"));
  assert.equal(link.origin, "https://allka.com.ar");
  assert.equal(link.pathname, "/productos/short-brb-t46jq");
  assert.equal(link.searchParams.get("utm_source"), "allka_archivo");
  assert.equal(link.searchParams.get("utm_medium"), "probador");
});

test("a color shows its own photo when the store named one after it, and the main one otherwise", () => {
  assert.equal(photoFor([PHOTO, BLUE], "azul"), BLUE);
  assert.equal(photoFor([PHOTO, BLUE], "rojo"), PHOTO);
  assert.equal(photoFor([PHOTO, BLUE]), PHOTO);
  // The word is looked for in the file name, not in the store's address.
  assert.equal(photoFor([PHOTO], "stores"), PHOTO);
  assert.equal(photoFor([], "azul"), undefined);
});

test("cards use the 480-pixel copy of a photo", () => {
  assert.equal(smallPhoto(PHOTO), PHOTO.replace("-1024-1024.jpg", "-480-0.jpg"));
  assert.equal(smallPhoto("https://x/y.jpg"), "https://x/y.jpg");
});

test("every garment kept in the catalog would pass the same checks as one read from the store", () => {
  for (const id of STORE_PIECE_IDS) {
    const { slug, fallback } = STORE_PIECES[id];
    assert.match(slug, /^[a-z0-9-]+$/);
    const again = factsFromProduct(
      product({
        name: fallback.name,
        image: fallback.photos,
        offers: { priceCurrency: "ARS", lowPrice: fallback.pricePesos, availability: "https://schema.org/InStock" },
      }),
    );
    assert.deepEqual(again, fallback, id);
  }
});
