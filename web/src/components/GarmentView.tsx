"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { dropOfGarment, garmentOf } from "@/catalog";
import { network } from "@/config/network";
import { useGarments, useNow } from "@/hooks/useGarments";
import { formatUsd } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { saleStatus } from "@/lib/sale";

import { BuyPanel } from "./BuyPanel";
import { StatusLabel } from "./StatusLabel";

const SIZE_KEY = "allka-archivo-size-";

export function GarmentView({ tokenId }: { tokenId: number }) {
  const { t, language } = useLanguage();
  const now = useNow();
  const garment = garmentOf(tokenId);
  const drop = dropOfGarment(tokenId);
  const { garments, drops, refetch } = useGarments([tokenId]);
  const [size, setSize] = useState<string | null>(null);

  useEffect(() => {
    try {
      setSize(window.localStorage.getItem(SIZE_KEY + tokenId));
    } catch {
      // No preference remembered.
    }
  }, [tokenId]);

  if (!garment) {
    return (
      <section className="section">
        <p>{t("unknownPiece")}</p>
        <Link href="/">{t("back")}</Link>
      </section>
    );
  }

  const onChain = garments.get(tokenId);
  const status = onChain && now > 0 ? saleStatus(onChain, drops.get(onChain.dropId), now) : undefined;
  const verified = onChain ? onChain.contentHash === garment.contentHash : undefined;

  const pick = (next: string) => {
    setSize(next);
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
          <span className="pixel small">{drop?.title}</span>
        </div>
        <div className="gallery scan">
          <span className="small muted">[foto y video]</span>
        </div>
      </div>

      <div>
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="row pixel small muted">
            <span>
              {t("edition")} {tokenId}
            </span>
            <StatusLabel status={status} />
          </div>
          <h1 className="pixel" style={{ margin: 0, fontSize: 28, lineHeight: 1.1 }}>
            {garment.name}
          </h1>
          <span style={{ fontSize: 20, fontWeight: 600 }}>
            {onChain ? `US$ ${formatUsd(onChain.price, language)}` : "…"}
          </span>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
            <div className="row">
              <span className="pixel small">{t("size")}</span>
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

          {onChain && status ? (
            <BuyPanel tokenId={tokenId} garment={onChain} status={status} onBought={refetch} />
          ) : (
            <p className="small muted">{t("loading")}</p>
          )}
          {verified === false && <p className="notice notice-strong">{t("notVerified")}</p>}
        </section>

        <section className="details" style={{ margin: "0 20px", borderTop: "1px solid var(--line)" }}>
          <div>
            <span className="pixel small">{t("thePiece")}</span>
            <span className="soft">{garment.description}</span>
          </div>
          <div id="guia">
            <span className="pixel small">{t("sizeGuide").toUpperCase()}</span>
            <span className="soft">[Medidas en cm por talle]</span>
          </div>
          <div>
            <span className="pixel small">{t("delivery")}</span>
            <span className="soft">{t("deliveryText")}</span>
          </div>
          <div>
            <span className="pixel small">{t("certificate")}</span>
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
