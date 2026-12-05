"use client";

import { useLanguage } from "@/lib/i18n";

/** Shown inside the page frame (header and footer stay) when a part of a page fails to show. */
export default function ErrorView({ retry }: { error: unknown; retry: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: "50vh" }}>
      <p className="soft" style={{ margin: 0 }}>
        {t("pageError")}
      </p>
      <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => retry()}>
        {t("retry")}
      </button>
    </section>
  );
}
