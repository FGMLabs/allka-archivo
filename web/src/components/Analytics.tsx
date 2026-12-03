import Script from "next/script";

import { ANALYTICS_CHANGE_EVENT, ANALYTICS_CHOICE_KEY, ANALYTICS_COOKIE_PREFIX, GA_MEASUREMENT_ID } from "@/config/analytics";
import { loaderSource } from "@/lib/analyticsLoader";

const loader = loaderSource({
  id: GA_MEASUREMENT_ID,
  choiceKey: ANALYTICS_CHOICE_KEY,
  changeEvent: ANALYTICS_CHANGE_EVENT,
  cookiePrefix: ANALYTICS_COOKIE_PREFIX,
});

/**
 * Starts Google Analytics on this page (see lib/analyticsLoader.ts for when it does not).
 * Rendered by the root layout only where the site measures (see config/analytics.ts).
 */
export function Analytics() {
  return (
    <Script id="allka-analytics" strategy="afterInteractive">
      {loader}
    </Script>
  );
}
