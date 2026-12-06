// The numbers the resale pages show: how a price is split, what counts as a price, and which listing or offer a
// button takes. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import { accepts, bestOfferFor, cheapestFor, numbersOf, parsePrice, splitOf, timeLeft } from "../src/lib/resale.ts";

const usd = (dollars) => BigInt(Math.round(dollars * 100)) * 10_000n;

test("a resale is split 95% to the seller, 3% to the brand and 2% to the treasury", () => {
  assert.deepEqual(splitOf(usd(100)), { seller: usd(95), royalty: usd(3), fee: usd(2) });
  assert.deepEqual(splitOf(usd(130)), { seller: usd(123.5), royalty: usd(3.9), fee: usd(2.6) });
});

test("both shares round down in favour of the seller, as in the contract, and nothing is lost", () => {
  // 1.000001 dollars: 3% is 30000.03 units and 2% is 20000.02 units.
  const split = splitOf(1_000_001n);
  assert.deepEqual(split, { seller: 950_001n, royalty: 30_000n, fee: 20_000n });
  for (const price of [1n, 49n, 50n, 99n, 1_000_000n, 1_234_567n, 999_999_999_999n]) {
    const { seller, royalty, fee } = splitOf(price);
    assert.equal(seller + royalty + fee, price);
    assert.ok(royalty * 10_000n <= price * 300n && fee * 10_000n <= price * 200n);
  }
});

test("a price is a whole number of dollars, and nothing else", () => {
  assert.equal(parsePrice("120"), usd(120));
  assert.equal(parsePrice(" 5 "), usd(5));
  for (const text of ["", "0", "000", "12,5", "12.50", "-3", "1e3", "12 000", "abc", "1234567890", "٣"]) {
    assert.equal(parsePrice(text), null, text);
  }
});

test("the time left is told in days, hours or minutes, rounded down", () => {
  const DAY = 86_400;
  assert.equal(timeLeft(12 * DAY + 5, 0), "12 d");
  assert.equal(timeLeft(2 * DAY, 0), "2 d");
  assert.equal(timeLeft(2 * DAY - 1, 0), "47 h");
  assert.equal(timeLeft(7200, 0), "2 h");
  assert.equal(timeLeft(7199, 0), "119 min");
  assert.equal(timeLeft(59, 0), "0 min");
  assert.equal(timeLeft(100, 500), "0 min");
});

const offer = (price, maxStorageFee, first = 0n, last = 2n ** 256n - 1n) => ({
  bidder: "0x0000000000000000000000000000000000000001",
  price,
  expiresAt: 0,
  maxStorageFee,
  firstTokenId: first,
  lastTokenId: last,
  mine: false,
  ready: true,
});
const book = (asks, offers) => ({ asks, offers, holdings: [], minPrice: usd(1), storageCeiling: usd(3), paused: false });
const holding = (tokenId, storageCeiling) => ({ tokenId, storageFee: 0n, storageCeiling, approved: true });

test("buy now takes the cheapest listing that is not the visitor's own", () => {
  const mine = { tokenId: 1, price: usd(90), expiresAt: 0, storageFee: 0n, mine: true };
  const theirs = { tokenId: 2, price: usd(100), expiresAt: 0, storageFee: 0n, mine: false };
  assert.equal(cheapestFor(book([mine, theirs], [])), theirs);
  assert.equal(cheapestFor(book([mine], [])), undefined);
  assert.equal(cheapestFor(book([], [])), undefined);
});

test("an offer accepts a garment by its number and by the most its storage can ever cost", () => {
  const narrow = offer(usd(95), usd(3), 201n, 203n);
  assert.equal(accepts(narrow, 201, usd(3)), true);
  assert.equal(accepts(narrow, 203, 0n), true);
  assert.equal(accepts(narrow, 200, usd(3)), false);
  assert.equal(accepts(narrow, 204, usd(3)), false);
  assert.equal(accepts(narrow, 202, usd(3) + 1n), false);
});

test("sell now takes the highest offer that accepts the garment", () => {
  const high = offer(usd(95), 0n);
  const low = offer(usd(80), usd(3));
  const forOthers = offer(usd(120), usd(3), 500n, 600n);
  const offers = book([], [forOthers, high, low]);
  assert.equal(bestOfferFor(offers, holding(1, 0n)), high);
  assert.equal(bestOfferFor(offers, holding(1, usd(1))), low);
  assert.equal(bestOfferFor(offers, holding(1, usd(4))), undefined);
  assert.equal(bestOfferFor(offers, holding(550, usd(3))), forOthers);
});

test("an offer for a design names its garments from the lowest number to the highest", () => {
  assert.deepEqual(numbersOf([202, 201, 203]), { first: 201n, last: 203n });
  assert.deepEqual(numbersOf([101]), { first: 101n, last: 101n });
});
