// The lines that start Google Analytics on a page, run against a pretend browser. Nothing here reaches Google.
// Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";

import {
  ANALYTICS_CHANGE_EVENT,
  ANALYTICS_CHOICE_KEY,
  ANALYTICS_COOKIE_PREFIX,
  GA_MEASUREMENT_ID,
  analyticsEnabledOnServer,
} from "../src/config/analytics.ts";
import { cookieNames, loaderSource } from "../src/lib/analyticsLoader.ts";

const loader = loaderSource({
  id: GA_MEASUREMENT_ID,
  choiceKey: ANALYTICS_CHOICE_KEY,
  changeEvent: ANALYTICS_CHANGE_EVENT,
  cookiePrefix: ANALYTICS_COOKIE_PREFIX,
});

/** A browser with only what the loader touches. storage: "ok", "throws" (site data blocked) or "missing". */
function open({ gpc, stored, storage = "ok" } = {}) {
  const store = new Map(stored === undefined ? [] : [[ANALYTICS_CHOICE_KEY, stored]]);
  const scripts = [];
  const pageEvents = [];
  const cookiesWritten = [];
  const localStorage = {
    getItem(key) {
      if (storage === "throws") throw new Error("SecurityError");
      return store.has(key) ? store.get(key) : null;
    },
  };
  const window = {
    location: { hostname: "archivo.allka.com.ar" },
    dispatchEvent: (event) => pageEvents.push(event.type),
    localStorage: storage === "missing" ? null : localStorage,
  };
  const document = {
    createElement: () => ({}),
    head: { appendChild: (element) => scripts.push(element.src) },
    set cookie(value) {
      cookiesWritten.push(value);
    },
  };
  class Event {
    constructor(type) {
      this.type = type;
    }
  }
  const navigator = gpc === undefined ? {} : { globalPrivacyControl: gpc };
  vm.runInNewContext(loader, { window, document, navigator, Event, Date });
  // Copied as plain data: what the loader builds belongs to the pretend browser, not to this test.
  const queue = JSON.parse(JSON.stringify(Array.from(window.dataLayer ?? [], (entry) => Array.from(entry))));
  return { window, scripts, pageEvents, cookiesWritten, queue, disabled: window[`ga-disable-${GA_MEASUREMENT_ID}`] };
}

function assertSilent(page, label) {
  assert.deepEqual(page.scripts, [], `${label}: no script is asked from Google`);
  assert.equal(page.window.gtag, undefined, `${label}: nothing is queued for Google`);
  assert.equal(page.window.dataLayer, undefined, `${label}: nothing is queued for Google`);
  assert.equal(page.disabled, true, `${label}: the measuring is marked as off`);
  assert.deepEqual(page.pageEvents, [], `${label}: the notice is not told to show`);
}

test("a first visit loads Google's own script directly, with the site's ID and no Tag Manager", () => {
  const page = open();
  assert.deepEqual(page.scripts, [`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`]);
  assert.ok(!loader.includes("gtm.js") && !loader.includes("GTM-"));
  assert.equal(page.disabled, undefined);
  assert.deepEqual(page.pageEvents, [ANALYTICS_CHANGE_EVENT]);
});

test("advertising is refused before anything else is said to Google, and the cookies are this address's own", () => {
  const { queue } = open();
  assert.deepEqual(queue[0], [
    "consent",
    "default",
    { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" },
  ]);
  // Google's live script only obeys these when they come as "set" commands before "js" (see the loader).
  assert.deepEqual(queue.slice(1, 5), [
    ["set", "cookie_prefix", "archivo"],
    ["set", "cookie_domain", "archivo.allka.com.ar"],
    ["set", "allow_google_signals", false],
    ["set", "allow_ad_personalization_signals", false],
  ]);
  assert.equal(queue[5][0], "js");
  assert.deepEqual(queue[6], [
    "config",
    GA_MEASUREMENT_ID,
    { allow_google_signals: false, allow_ad_personalization_signals: false },
  ]);
  assert.equal(queue.length, 7);
});

test("a visitor who said NO MEDIR is not measured on the next pages, and the site's cookies are forgotten", () => {
  const page = open({ stored: "off" });
  assertSilent(page, "stored off");
  for (const name of cookieNames(GA_MEASUREMENT_ID, ANALYTICS_COOKIE_PREFIX)) {
    assert.ok(
      page.cookiesWritten.some((cookie) => cookie.startsWith(`${name}=; expires=Thu, 01 Jan 1970`)),
      `${name} is expired`,
    );
  }
  assert.deepEqual(cookieNames("G-SMXHSYQ1M1", "archivo"), ["archivo_ga", "archivo_ga_SMXHSYQ1M1"]);
});

test("a browser that sends Global Privacy Control is never measured, whatever was answered before", () => {
  assertSilent(open({ gpc: true }), "privacy signal");
  assertSilent(open({ gpc: true, stored: "ok" }), "privacy signal after ENTENDIDO");
});

test("a browser that does not let the site keep the answer is not measured", () => {
  assertSilent(open({ storage: "throws" }), "site data blocked");
  assertSilent(open({ storage: "missing" }), "no storage at all");
});

test("ENTENDIDO, or any other stored value, keeps measuring", () => {
  assert.equal(open({ stored: "ok" }).scripts.length, 1);
  assert.equal(open({ stored: "something else" }).scripts.length, 1);
  assert.equal(open({ gpc: false }).scripts.length, 1);
});

test("only the public site measures: Vercel's production, or a build that asks for it", () => {
  const saved = { ...process.env };
  try {
    delete process.env.VERCEL_ENV;
    delete process.env.ALLKA_ANALYTICS;
    assert.equal(analyticsEnabledOnServer(), false);
    process.env.VERCEL_ENV = "preview";
    assert.equal(analyticsEnabledOnServer(), false);
    process.env.VERCEL_ENV = "production";
    assert.equal(analyticsEnabledOnServer(), true);
    process.env.VERCEL_ENV = "development";
    process.env.ALLKA_ANALYTICS = "on";
    assert.equal(analyticsEnabledOnServer(), true);
    process.env.ALLKA_ANALYTICS = "true";
    assert.equal(analyticsEnabledOnServer(), false);
  } finally {
    process.env = saved;
  }
});
