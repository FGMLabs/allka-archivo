/**
 * Visits and the steps of a purchase are measured with Google Analytics, loaded directly from Google (no Tag Manager,
 * so nobody with access to a tag account can put code on the pages where people sign).
 */
export const GA_MEASUREMENT_ID = "G-SMXHSYQ1M1";

/** Where this phone keeps the visitor's choice: "ok" (saw the notice) or "off" (do not measure). */
export const ANALYTICS_CHOICE_KEY = "allka-archivo-analytics";

/**
 * The measuring keeps its own cookies ("archivo_ga…"), set only for this address. Without this, Google's script
 * would share the visitor's number with the store at allka.com.ar, which has its own Analytics.
 */
export const ANALYTICS_COOKIE_PREFIX = "archivo";

/** Sent on the page when the measuring starts or the visitor changes their choice, so the notice and the footer follow. */
export const ANALYTICS_CHANGE_EVENT = "allka-analytics-change";

/**
 * Only the public site measures: previews, local runs and the tests never load Google's script.
 * Read on the server, where the page is built; the browser does not know these variables.
 */
export function analyticsEnabledOnServer(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.ALLKA_ANALYTICS === "on";
}
