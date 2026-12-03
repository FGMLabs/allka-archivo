"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { dropOfGarment, garmentOf } from "@/catalog";
import { network } from "@/config/network";
import { useGarments, useNow } from "@/hooks/useGarments";
import { saleOf, track } from "@/lib/analytics";
import { days, formatUsd } from "@/lib/format";
import { fill, useLanguage } from "@/lib/i18n";

import { BuyPanel } from "./BuyPanel";
import { StatusLabel } from "./StatusLabel";

const SIZE_KEY = "allka-archivo-size-";

export function GarmentView({ tokenId }: { tokenId: number }) {
  const { t, language } = useLanguage();
  const now = useNow();
  const garment = garmentOf(tokenId);
  const drop = dropOfGarment(tokenId);
  const { garments, drops, statusOf, isError, refetch } = useGarments([tokenId]);
  const [size, setSize] = useState<string | null>(null);

  useEffect(() => {
    try {
      setSize(window.localStorage.getItem(SIZE_KEY + tokenId));
    } catch {
      // No preference remembered.
    }
  }, [tokenId]);

  const onChain = garments.get(tokenId);
  const listed = onChain !== undefined && onChain.dropId > 0;
  const listedPrice = listed ? onChain.price : undefined;

  // Counted as seen once per visit to this page, when the contract has answered with its price.
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!garment || listedPrice === undefined || seen.current === tokenId) return;
    seen.current = tokenId;
    track("view_item", saleOf(tokenId, garment.name, listedPrice));
  }, [tokenId, garment, listedPrice]);

  if (!garment) {
    return (
      <section className="section">
        <p>{t("unknownPiece")}</p>
        <Link href="/">{t("back")}</Link>
      </section>
    );
  }

  const status = statusOf(tokenId, now);
  // The fingerprint the contract keeps for this garment, against the one of the data this page shows.
  const verified = listed ? onChain.contentHash === garment.contentHash : undefined;
  const terms = listed ? drops.get(onChain.dropId) : undefined;

  const pick = (next: string) => {
    setSize(next);
    track("select_size", { item_id: String(tokenId), size: next });
    try {
      window.localStorage.setItem(SIZE_KEY + tokenId, next);
    } catch {
      // Remembered only for this visit.
    }
  };

  return (
    <div className="product">
      <div>
        <div className="header" style={{ borderBottom: "1px solid var(--line)" }}>
          <Link href="/" className="small muted" style={{ textDecoration: "none" }}>
            {t("back")}
          </Link>
          <span className="display small">{drop?.title}</span>
        </div>
        <div className="gallery scan">
          <span className="small muted">[foto y video]</span>
        </div>
      </div>

      <div>
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="row display small muted">
            <span>
              {t("edition")} {tokenId}
            </span>
            <StatusLabel status={status} />
          </div>
          <h1 className="display" style={{ margin: 0, fontSize: 28, lineHeight: 1.1 }}>
            {garment.name}
          </h1>
          <span style={{ fontSize: 20, fontWeight: 600 }}>
            {listed ? `US$ ${formatUsd(onChain.price, language)}` : "…"}
          </span>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
            <div className="row">
              <span className="display small">{t("size")}</span>
              <a href="#guia" className="small soft">
                {t("sizeGuide")}
              </a>
            </div>
            <div className="sizes">
              {garment.sizes.map((s) => (
                <button key={s} type="button" className="size" aria-pressed={size === s} onClick={() => pick(s)}>
                  {s}
                </button>
              ))}
            </div>
            <span className="small muted">{t("sizeNote")}</span>
          </div>

          {terms && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="display small">{t("storageTitle")}</span>
              <span className="small soft">
                {terms.feePerPeriod === 0n || terms.maxFee === 0n
                  ? t("storageFree")
                  : fill(days(terms.freePeriod) > 0 ? t("storageTerms") : t("storageTermsNoFree"), {
                      days: String(days(terms.freePeriod)),
                      fee: formatUsd(terms.feePerPeriod, language),
                      max: formatUsd(terms.maxFee, language),
                    })}
              </span>
            </div>
          )}

          {verified === false ? (
            // The data on this page is not what the contract recorded: buying is not offered.
            <p className="notice notice-strong">{t("notVerified")}</p>
          ) : onChain && status ? (
            <BuyPanel tokenId={tokenId} garment={onChain} status={status} onBought={refetch} />
          ) : (
            <p className="small muted" role="status">
              {isError ? t("readError") : t("loading")}
            </p>
          )}
        </section>

        <section className="details" style={{ margin: "0 20px", borderTop: "1px solid var(--line)" }}>
          <div>
            <span className="display small">{t("thePiece")}</span>
            <span className="soft">{garment.description}</span>
          </div>
          <div id="guia">
            <span className="display small">{t("sizeGuide").toUpperCase()}</span>
            <span className="soft">[Medidas en cm por talle]</span>
          </div>
          <div>
            <span className="display small">{t("delivery")}</span>
            <span className="soft">{t("deliveryText")}</span>
          </div>
          <div>
            <span className="display small">{t("certificate")}</span>
            <span className="soft">{t("certificateText")}</span>
            {verified && <span className="small">{t("verified")}</span>}
            {network.explorerUrl && (
              <a
                href={`${network.explorerUrl}/address/${network.contracts.prenda}`}
                target="_blank"
                rel="noreferrer"
                className="small"
              >
                {t("seeContract")}
              </a>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
