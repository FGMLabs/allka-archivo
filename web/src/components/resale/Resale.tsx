"use client";

import { resaleDesign, resalePreview } from "@/catalog/resale";
import { useLanguage } from "@/lib/i18n";

import { PreviewDesignResale, PreviewResaleIndex } from "./ResalePreview";

/** The resale's front page: the sample where the market with offers is not deployed yet. */
export function ResaleIndex() {
  const { t } = useLanguage();
  if (resalePreview) return <PreviewResaleIndex />;
  return <section className="section small muted">{t("soon")}</section>;
}

/** The resale of one design. */
export function DesignResale({ slug }: { slug: string }) {
  const { t } = useLanguage();
  const design = resaleDesign(slug);
  if (!design) return null;
  if (resalePreview) return <PreviewDesignResale design={design} />;
  return <section className="section small muted">{t("soon")}</section>;
}
