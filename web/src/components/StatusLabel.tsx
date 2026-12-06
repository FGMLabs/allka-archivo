"use client";

import { useNow } from "@/hooks/useGarments";
import { countdown } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import type { SaleStatus } from "@/lib/sale";

/** "EN VENTA", "ABRE EN 00:09:12", "VENDIDA"... */
export function StatusLabel({ status }: { status: SaleStatus | undefined }) {
  const { t } = useLanguage();
  const now = useNow();
  if (!status) return <span className="muted">…</span>;
  switch (status.kind) {
    case "open":
      return <span>{t("onSale")}</span>;
    case "early":
      return <span>{t("earlyAccess")}</span>;
    case "upcoming":
      return (
        <span>
          {t("opensIn")} {countdown(status.opensAt, now)}
        </span>
      );
    case "paused":
      return <span className="muted">{t("paused")}</span>;
    case "sold":
      return <span className="muted">{t("sold")}</span>;
    case "closed":
    case "notListed":
      return <span className="muted">{t("closed")}</span>;
  }
}
