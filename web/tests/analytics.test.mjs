// What must never reach Google Analytics: a wallet, a contract, an operation hash, a nick.
// Run: npm test   (Node 22, which reads the TypeScript file directly)
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { cleanParams, cleanValue } from "../src/lib/analyticsClean.ts";

const WALLET = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const HASH = "0x62dd74f25512ff92af4f831ad23cf7ca0553f250b8b4fd0c2d01d12cfbef046f";

test("a wallet address never goes through: whole, shortened, in lower case or inside a text", () => {
  for (const value of [WALLET, WALLET.toLowerCase(), "0x7099…79C8", `bought by ${WALLET}`, WALLET.slice(2)]) {
    assert.equal(cleanValue(value), undefined, value);
  }
  assert.deepEqual(cleanParams({ wallet: WALLET, piece: "nft-101" }), { piece: "nft-101" });
});

test("an operation hash never goes through, with or without 0x", () => {
  assert.equal(cleanValue(HASH), undefined);
  assert.equal(cleanValue(HASH.slice(2)), undefined);
  assert.deepEqual(cleanParams({ transaction_id: HASH, value: 5 }), { value: 5 });
});

test("the values the site does send stay as they are", () => {
  const sale = {
    transaction_id: "t1796259999999-123456",
    currency: "USD",
    value: 5,
    items: [{ item_id: "102", item_name: "Prenda de prueba 102", price: 5 }],
  };
  assert.deepEqual(cleanParams(sale), sale);
  assert.deepEqual(cleanParams({ piece: "camo-remera", slot: "top", source: "fitting" }), {
    piece: "camo-remera",
    slot: "top",
    source: "fitting",
  });
  assert.deepEqual(cleanParams({ wallet: "MetaMask", ok: true }), { wallet: "MetaMask", ok: true });
});

test("a garment's name with its measures is not mistaken for an address", () => {
  for (const name of ["Bufanda 30x180cm", "Toalla 70x140cm", "Bandera 100x150"]) {
    assert.equal(cleanValue(name), name);
  }
  // An address glued to a word still does not pass when it is whole.
  assert.equal(cleanValue(`user${WALLET}`), undefined);
});

test("a number too big to be a count or a price is dropped: it could be a wallet written as a number", () => {
  assert.equal(cleanValue(Number(WALLET)), undefined);
  assert.equal(cleanValue(-1e13), undefined);
  assert.equal(cleanValue(1796259999999), undefined);
  assert.equal(cleanValue(250000.5), 250000.5);
});

test("anything that is not a short plain value is dropped", () => {
  const odd = {
    nested: { wallet: WALLET },
    list: [WALLET],
    fn: () => WALLET,
    nothing: null,
    missing: undefined,
    big: 10n,
    nan: Number.NaN,
    endless: Number.POSITIVE_INFINITY,
    long: "a".repeat(81),
  };
  assert.deepEqual(cleanParams(odd), {});
});

test("a key that looks like an address is dropped with its value", () => {
  assert.deepEqual(cleanParams({ [WALLET]: "yes", size: "M" }), { size: "M" });
});

test("items keep only plain fields, lose anything nested, and are at most ten", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ item_id: String(i), owner: WALLET, extra: { deep: 1 } }));
  const cleaned = cleanParams({ items });
  assert.equal(cleaned.items.length, 10);
  assert.deepEqual(cleaned.items[0], { item_id: "0" });
  assert.deepEqual(cleanParams({ items: [WALLET, null, [1], { item_id: "7" }] }), { items: [{ item_id: "7" }] });
});

// A guard for whoever edits the site later: it catches a measuring call that names the wallet, the nick or a hash
// in its own text. It cannot follow a value through another variable; the list of fields per event does that.
function sources(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

test("no measuring call in the site is given a wallet, a nick or a hash", () => {
  const forbidden = /\b(address|account|owner|txHash|hash|nick|draft|signature)\b/;
  let calls = 0;
  for (const path of sources(fileURLToPath(new URL("../src", import.meta.url)))) {
    const text = readFileSync(path, "utf8");
    for (let at = text.indexOf("track("); at !== -1; at = text.indexOf("track(", at + 1)) {
      if (/[\w.]/.test(text[at - 1] ?? "")) continue; // part of another name
      let depth = 0;
      let end = at + "track".length;
      do {
        if (text[end] === "(") depth += 1;
        if (text[end] === ")") depth -= 1;
        end += 1;
      } while (depth > 0 && end < text.length);
      const call = text.slice(at, end);
      if (call.startsWith("track<")) continue; // the function's own declaration
      calls += 1;
      assert.ok(!forbidden.test(call), `${path}: ${call}`);
    }
  }
  assert.ok(calls >= 15, `expected the site's measuring calls, found ${calls}`);
});
