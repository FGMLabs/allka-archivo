/**
 * The lines that start Google Analytics on a page, as text. The root layout puts them in the page and the tests run
 * them against a pretend browser. No imports here on purpose: the tests load this file on its own.
 */
export interface LoaderSettings {
  id: string;
  choiceKey: string;
  changeEvent: string;
  cookiePrefix: string;
}

/** The two cookies Google's script keeps for this site: the visitor and the visit. */
export function cookieNames(id: string, cookiePrefix: string): string[] {
  return [`${cookiePrefix}_ga`, `${cookiePrefix}_ga_${id.replace(/^G-/, "")}`];
}

/**
 * Nothing is asked from Google when the visitor said no on this phone, when the browser sends the Global Privacy
 * Control signal, or when the browser does not let the site keep the visitor's answer.
 * Advertising features stay off: no Google signals, no ad personalization, no ad cookies.
 * The cookies are this address's own ("archivo_ga…"), so the store at allka.com.ar does not share its visitors with it.
 *
 * The cookie and advertising settings go in "set" commands before "js". Checked against Google's live script on
 * 03/12/2026: written inside the "config" command, as Google's reference also shows, they were ignored (the cookies
 * came out as "_ga…" on allka.com.ar, with the store's visitor number).
 */
export function loaderSource({ id, choiceKey, changeEvent, cookiePrefix }: LoaderSettings): string {
  return `(function () {
  var id = ${JSON.stringify(id)};
  var off = navigator.globalPrivacyControl === true;
  try {
    off = off || window.localStorage.getItem(${JSON.stringify(choiceKey)}) === "off";
  } catch (e) {
    off = true;
  }
  if (off) {
    window["ga-disable-" + id] = true;
    ${JSON.stringify(cookieNames(id, cookiePrefix))}.forEach(function (name) {
      var gone = name + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
      try {
        document.cookie = gone;
        document.cookie = gone + "; domain=" + window.location.hostname;
      } catch (e) {}
    });
    return;
  }
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  gtag("set", "cookie_prefix", ${JSON.stringify(cookiePrefix)});
  gtag("set", "cookie_domain", window.location.hostname);
  gtag("set", "allow_google_signals", false);
  gtag("set", "allow_ad_personalization_signals", false);
  gtag("js", new Date());
  gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  var script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.appendChild(script);
  window.dispatchEvent(new Event(${JSON.stringify(changeEvent)}));
})();`;
}
