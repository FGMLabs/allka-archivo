"use client";

import Link from "next/link";

import type { Design } from "@/catalog";
import { formatPrice } from "@/lib/format";
import { fill, useLanguage } from "@/lib/i18n";
import type { DesignBook } from "@/lib/resale";

import { GarmentIcon } from "../GarmentIcon";

export interface ResaleItem {
  design: Design;
  dropTitle: string;
  /** Undefined while it is being read. */
  book: DesignBook | undefined;
}

/** The front page of the resale: every design with the lowest price asked for it and the best offer made for it. */
export function ResaleIndexView({ items, isError }: { items: ResaleItem[]; isError: boolean }) {
  const { t, language } = useLanguage();
  const usd = (amount: bigint) => formatPrice(amount, language);
  return (
    <>
      <section className="hero" style={{ paddingTop: 28, gap: 14 }}>
        <h1 className="display" style={{ fontSize: 64 }}>
          {t("resale")}
        </h1>
        <p className="soft" style={{ margin: 0, maxWidth: 460 }}>
          {t("resaleIntro")}
        </p>
        {isError && (
          <p className="small soft" role="status" style={{ margin: 0 }}>
            {t("readError")}
          </p>
        )}
      </section>

      <section className="section">
        <div className="grid">
          {items.map(({ design, dropTitle, book }) => {
            const units = design.tokenIds.length;
            const lowest = book?.asks[0];
            const mine = book?.myOffer?.ready ? book.myOffer : undefined;
            const others = book?.offers[0];
            const top = mine && (!others || mine.price >= others.price) ? mine : others;
            return (
              <Link key={design.slug} href={`/reventa/${design.slug}`} className="card">
                <div className="photo garment-photo">
                  <GarmentIcon kind={design.look.kind} color={design.look.color} accent={design.look.accent} />
                </div>
                <span className="display muted" style={{ fontSize: 12 }}>
                  {dropTitle} · {units === 1 ? t("unitsOne") : fill(t("unitsMany"), { count: String(units) })}
                </span>
                <span className="small soft">{design.name}</span>
                <div className="row small">
                  <span className="muted">{t("fromPrice")}</span>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{!book ? "…" : lowest ? usd(lowest.price) : "—"}</span>
                </div>
                <div className="row small">
                  <span className="muted">{t("offerPrice")}</span>
                  <span>{!book ? "…" : top ? usd(top.price) : "—"}</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="box steps">
        <h2 className="display" style={{ margin: 0, fontSize: 18 }}>
          {t("howResale")}
        </h2>
        {(["howResale1", "howResale2", "howResale3"] as const).map((key, i) => (
          <div key={key}>
            <span className="display" style={{ fontSize: 20 }}>
              0{i + 1}
            </span>
            <span className="soft">{t(key)}</span>
          </div>
        ))}
        <div className="notice" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="display small" style={{ color: "var(--ink)" }}>
            {t("splitTitle")}
          </span>
          <span>{t("splitText")}</span>
        </div>
      </section>
    </>
  );
}
