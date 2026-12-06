"use client";

import { useLanguage, type TextKey } from "@/lib/i18n";

const steps: [string, TextKey, TextKey][] = [
  ["01", "step1Title", "step1Text"],
  ["02", "step2Title", "step2Text"],
  ["03", "step3Title", "step3Text"],
];

export function HowItWorks() {
  const { t } = useLanguage();
  return (
    <>
      <section className="box steps">
        <h2 className="display" style={{ margin: 0, fontSize: 18 }}>
          {t("howItWorks")}
        </h2>
        {steps.map(([n, title, text]) => (
          <div key={n}>
            <span className="display" style={{ fontSize: 20 }}>
              {n}
            </span>
            <div>
              <strong style={{ fontWeight: 600 }}>{t(title)}</strong>
              <br />
              <span className="soft">{t(text)}</span>
            </div>
          </div>
        ))}
      </section>
      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="status display" style={{ color: "#fff" }}>
          <span className="dot dot-hollow" />
          <span>{t("earlyAccess")}</span>
        </div>
        <p className="soft" style={{ margin: 0 }}>
          {t("earlyAccessText")}
        </p>
      </section>
    </>
  );
}
