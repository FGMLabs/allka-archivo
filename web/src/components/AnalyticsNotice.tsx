"use client";

import { useEffect, useState } from "react";

import { isMeasuring, loadChoice, onChoiceChange, saveChoice } from "@/lib/analytics";
import { useLanguage } from "@/lib/i18n";

/**
 * Says that visits are measured, until the visitor answers. It stays at the bottom of the screen meanwhile.
 * The outer box is always in the page so that a screen reader announces the notice when it appears.
 */
export function AnalyticsNotice() {
  const { t } = useLanguage();
  const [show, setShow] = useState(false);

  useEffect(() => {
    const check = () => setShow(isMeasuring() && loadChoice() === null);
    check();
    return onChoiceChange(check);
  }, []);

  const answer = (choice: "ok" | "off") => {
    saveChoice(choice);
    // The notice leaves the page: the keyboard goes back to the content instead of being left nowhere.
    document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
  };

  return (
    <div className="consent-slot" aria-live="polite">
      {show && (
        <aside className="consent" aria-label={t("analyticsTitle")}>
          <span>{t("analyticsNotice")}</span>
          <div>
            <button type="button" className="btn" onClick={() => answer("ok")}>
              {t("analyticsOk")}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => answer("off")}>
              {t("analyticsOff")}
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}

/** In the footer: the way to change the answer later, in both directions. */
export function AnalyticsSwitch() {
  const { t } = useLanguage();
  const [state, setState] = useState<"measuring" | "off" | "none">("none");

  useEffect(() => {
    const check = () => setState(isMeasuring() ? "measuring" : loadChoice() === "off" ? "off" : "none");
    check();
    return onChoiceChange(check);
  }, []);

  if (state === "none") return null;
  if (state === "measuring") {
    return (
      <button type="button" className="lang" style={{ alignSelf: "flex-start", textAlign: "left" }} onClick={() => saveChoice("off")}>
        {t("analyticsStop")}
      </button>
    );
  }
  return (
    <button
      type="button"
      className="lang"
      style={{ alignSelf: "flex-start", textAlign: "left" }}
      onClick={() => {
        saveChoice("ok");
        // Google's script was not loaded on this page: it starts with the next one.
        window.location.reload();
      }}
    >
      {t("analyticsResume")}
    </button>
  );
}
