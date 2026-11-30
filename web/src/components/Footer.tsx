"use client";

import { network } from "@/config/network";
import { useLanguage } from "@/lib/i18n";

export function Footer() {
  const { t } = useLanguage();
  return (
    <footer className="footer">
      <span className="display" style={{ fontSize: 12, color: "#fff" }}>
        ALLKA ARCHIVO
      </span>
      <span>{t("footer")}</span>
      {network.explorerUrl && (
        <a href={`${network.explorerUrl}/address/${network.contracts.venta}`} target="_blank" rel="noreferrer">
          {t("seeContract")}
        </a>
      )}
    </footer>
  );
}
