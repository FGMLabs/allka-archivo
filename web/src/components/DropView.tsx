"use client";

import Link from "next/link";

import { garmentOf, type CatalogDrop } from "@/catalog";
import { useGarments, useNow } from "@/hooks/useGarments";
import { countdown, formatUsd } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import type { SaleStatus } from "@/lib/sale";

import { StatusLabel } from "./StatusLabel";

/** The drop's headline and its grid of pieces, with price and status read from the contracts. */
export function DropView({ drop }: { drop: CatalogDrop }) {
  const { t, language } = useLanguage();
  const now = useNow();
  const { garments, statusOf, isError } = useGarments(drop.tokenIds);

  const statuses = new Map<number, SaleStatus>();
  for (const tokenId of drop.tokenIds) {
    const status = statusOf(tokenId, now);
    if (status) statuses.set(tokenId, status);
  }
  const all = [...statuses.values()];
  const loaded = all.length === drop.tokenIds.length;
  const upcoming = all.find((s) => s.kind === "upcoming");
  const left = all.filter((s) => s.kind === "open" || s.kind === "early" || s.kind === "upcoming" || s.kind === "paused").length;

  let headline = "…";
  if (loaded) {
    if (all.some((s) => s.kind === "open")) headline = `${t("onSale")} · ${left} ${t("piecesCount")}`;
    else if (all.some((s) => s.kind === "paused")) headline = t("paused");
    else if (all.some((s) => s.kind === "early")) headline = `${t("earlyAccess")} · ${left} ${t("piecesCount")}`;
    else if (upcoming && upcoming.kind === "upcoming") headline = `${t("opensIn")} ${countdown(upcoming.opensAt, now)}`;
    else headline = t("soldOut");
  }

  return (
    <>
      <section className="hero">
        <div className="status">
          <span className="dot" />
          <span>{headline}</span>
        </div>
        <h1 className="display">
          {drop.title.split(" ")[0]}
          <br />
          {drop.title.split(" ")[1]}
        </h1>
        <p className="soft" style={{ margin: 0, maxWidth: 420 }}>
          {t("heroText")}
        </p>
        {isError && !loaded && (
          <p className="small soft" role="status" style={{ margin: 0 }}>
            {t("readError")}
          </p>
        )}
        <a href="#piezas" className="btn" style={{ alignSelf: "flex-start" }}>
          {t("seePieces")}
        </a>
      </section>

      <section id="piezas" className="section" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="row">
          <h2 className="display" style={{ margin: 0, fontSize: 18 }}>
            {t("pieces")}
          </h2>
          <span className="small muted">{t("payWith")}</span>
        </div>
        <div className="grid">
          {drop.tokenIds.map((tokenId) => {
            const garment = garmentOf(tokenId);
            const onChain = garments.get(tokenId);
            return (
              <Link key={tokenId} href={`/prenda/${tokenId}`} className="card">
                <div className="photo scan">
                  <span className="small muted" style={{ fontSize: 10 }}>
                    [foto]
                  </span>
                </div>
                <div className="row display" style={{ fontSize: 12 }}>
                  <span>
                    {t("edition")} {tokenId}
                  </span>
                  <StatusLabel status={statuses.get(tokenId)} />
                </div>
                <span className="small soft">{garment?.name}</span>
                <span style={{ fontWeight: 600 }}>
                  {onChain && onChain.dropId > 0 ? `US$ ${formatUsd(onChain.price, language)}` : "…"}
                </span>
                <div className="chips">
                  {garment?.sizes.map((size) => (
                    <span key={size} className="chip">
                      {size}
                    </span>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
        <Link href="/reventa" className="small tap" style={{ alignSelf: "flex-start" }}>
          {t("lookInResale")}
        </Link>
      </section>
    </>
  );
}
