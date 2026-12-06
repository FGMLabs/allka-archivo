"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";

import type { Design } from "@/catalog";
import { useNow } from "@/hooks/useGarments";
import { formatPrice, formatUsd } from "@/lib/format";
import { fill, useLanguage } from "@/lib/i18n";
import { bestOfferFor, cheapestFor, timeLeft, type Ask, type DesignBook, type Holding, type Offer } from "@/lib/resale";

import { GarmentIcon } from "../GarmentIcon";
import { ApproveOfferButton, BuyPanel, ListPanel, OfferPanel, SellPanel, WithdrawButton } from "./ResalePanels";

/**
 * The form that is open, with the listing, the garment or the offer it is about as they were when it was opened:
 * the form stays as it is while the page refreshes under it, and the contract has the last word when it is signed.
 */
type Open =
  | { kind: "buy"; ask: Ask }
  | { kind: "offer" }
  | { kind: "list"; holding: Holding }
  | { kind: "sell"; holding: Holding; offer: Offer }
  | null;

/** One of the two prices of the design, as large as its length lets it be in half a phone's screen. */
function Amount({ text }: { text: string }) {
  return (
    <span className="amount" style={{ "--chars": text.length } as CSSProperties}>
      {text}
    </span>
  );
}

/**
 * The resale of one design: the lowest price asked and the best offer side by side, what the visitor can do about
 * each, and under them every listing and every offer. The same view shows what was read from the market contract
 * and the sample of the preview.
 */
export function DesignResaleView({
  design,
  dropTitle,
  book,
  isError,
  preview,
  onChange,
}: {
  design: Design;
  dropTitle: string;
  /** Undefined while it is being read. */
  book: DesignBook | undefined;
  isError: boolean;
  preview: boolean;
  onChange: () => void;
}) {
  const { t, language } = useLanguage();
  const now = useNow();
  const [open, setOpen] = useState<Open>(null);
  const usd = (amount: bigint) => formatPrice(amount, language);
  const until = (moment: number) => (now === 0 ? "" : fill(t("expiresIn"), { time: timeLeft(moment, now) }));
  const units = design.tokenIds.length;

  // The holder's garment the two shortcuts act on: one that is not listed yet, if there is one.
  const holdings = book?.holdings ?? [];
  const spare = holdings.find((holding) => !holding.ask) ?? holdings[0];
  // The garment an offer can be taken with right now, and that offer: the highest offer any of the holder's
  // garments can take and, among garments that can take it, one that is not listed.
  const sale = book
    ? holdings
        .map((holding) => ({ holding, offer: bestOfferFor(book, holding) }))
        .filter((pair): pair is { holding: Holding; offer: Offer } => pair.offer !== undefined)
        .sort((a, b) =>
          a.offer.price !== b.offer.price
            ? a.offer.price < b.offer.price
              ? 1
              : -1
            : Number(Boolean(a.holding.ask)) - Number(Boolean(b.holding.ask)),
        )[0]
    : undefined;
  const cheapest = book ? cheapestFor(book) : undefined;
  const lowest = book?.asks[0];
  // The best offer on show: somebody else's, or the visitor's own while it can be taken.
  const mine = book?.myOffer;
  const others = book?.offers[0];
  const top = mine?.ready && (!others || mine.price >= others.price) ? mine : others;
  const stopped = book?.paused === true;

  const toggle = (next: Exclude<Open, null>) => setOpen(open?.kind === next.kind ? null : next);

  return (
    <div>
      <div className="header" style={{ borderBottom: "1px solid var(--line)" }}>
        <Link href="/reventa" className="small muted" style={{ textDecoration: "none" }}>
          {`< ${t("resale")}`}
        </Link>
        <span className="display small">{dropTitle}</span>
      </div>

      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="piece">
          <div className="design-thumb">
            <GarmentIcon kind={design.look.kind} color={design.look.color} accent={design.look.accent} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
            <span className="display small muted">
              {t("design")} · {units === 1 ? t("unitsOne") : fill(t("unitsMany"), { count: String(units) })}
            </span>
            <h1 className="display" style={{ margin: 0, fontSize: 26, lineHeight: 1.05, overflowWrap: "anywhere" }}>
              {design.name}
            </h1>
            {units > 1 && <span className="small soft">{t("sameRight")}</span>}
          </div>
        </div>

        {!book ? (
          <p className="small muted" role="status" style={{ margin: 0 }}>
            {isError ? t("readError") : t("loading")}
          </p>
        ) : (
          <>
            {isError && (
              // What is on the page was read a moment ago and could not be read again just now.
              <p className="small soft" role="status" style={{ margin: 0 }}>
                {t("readError")}
              </p>
            )}
            {stopped && (
              <p className="notice notice-strong" style={{ margin: 0 }}>
                {t("resalePaused")}
              </p>
            )}

            <div className="quotes">
              <div className="quote">
                <span className="display small muted">{t("lowestAsk")}</span>
                <Amount text={lowest ? usd(lowest.price) : "—"} />
                <span className="small muted grow">
                  {lowest ? (lowest.mine ? t("ownListing") : until(lowest.expiresAt)) : t("noAsk")}
                </span>
                <button
                  type="button"
                  className="btn btn-block"
                  disabled={!cheapest || stopped}
                  aria-pressed={open?.kind === "buy"}
                  onClick={() => cheapest && toggle({ kind: "buy", ask: cheapest })}
                >
                  {t("buyNow")}
                </button>
              </div>
              <div className="quote">
                <span className="display small muted">{t("bestOffer")}</span>
                <Amount text={top ? usd(top.price) : "—"} />
                <span className="small muted grow">
                  {top ? (top.mine ? t("yourOffer") : until(top.expiresAt)) : t("noOffer")}
                </span>
                <button
                  type="button"
                  className="btn btn-block"
                  disabled={!sale || stopped}
                  aria-pressed={open?.kind === "sell"}
                  onClick={() => sale && toggle({ kind: "sell", holding: sale.holding, offer: sale.offer })}
                >
                  {t("sellNow")}
                </button>
              </div>
            </div>

            <div className="duo">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={stopped}
                aria-pressed={open?.kind === "offer"}
                onClick={() => toggle({ kind: "offer" })}
              >
                {t("makeOffer")}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!spare || stopped}
                aria-pressed={open?.kind === "list"}
                onClick={() => spare && toggle({ kind: "list", holding: spare })}
              >
                {t("listMine")}
              </button>
            </div>
            {holdings.length === 0 ? (
              <span className="small muted">{t("needPiece")}</span>
            ) : (
              !sale && others && <span className="small muted">{t("noOfferForPiece")}</span>
            )}

            {open && (
              <div className="panel">
                {open.kind === "buy" && <BuyPanel key={open.ask.tokenId} ask={open.ask} preview={preview} onChange={onChange} />}
                {open.kind === "offer" && <OfferPanel design={design} book={book} preview={preview} onChange={onChange} />}
                {open.kind === "list" && (
                  <ListPanel key={open.holding.tokenId} book={book} holding={open.holding} preview={preview} onChange={onChange} />
                )}
                {open.kind === "sell" && (
                  <SellPanel
                    key={open.holding.tokenId}
                    holding={open.holding}
                    offer={open.offer}
                    preview={preview}
                    onChange={onChange}
                  />
                )}
                <button type="button" className="as-link small" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(null)}>
                  {t("close")}
                </button>
              </div>
            )}

            <div className="notice" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span className="display small" style={{ color: "var(--ink)" }}>
                {t("splitTitle")}
              </span>
              <span>{t("splitText")}</span>
            </div>
          </>
        )}
      </section>

      {book && (holdings.length > 0 || mine) && (
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: "1px solid var(--line)" }}>
          {holdings.length > 0 && (
            <>
              <h2 className="display" style={{ margin: 0, fontSize: 18 }}>
                {t("yourPieces")}
              </h2>
              <div className="lines">
                {holdings.map((holding) => (
                  <div key={holding.tokenId}>
                    <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span>
                        {t("edition")} {holding.tokenId}
                      </span>
                      <span className="small muted">
                        {holding.ask
                          ? `${fill(t("listedAt"), { price: formatUsd(holding.ask.price, language) })} · ${until(holding.ask.expiresAt)}`
                          : t("notListed")}
                      </span>
                    </span>
                    <span style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-ghost mini"
                        disabled={stopped}
                        onClick={() => setOpen({ kind: "list", holding })}
                      >
                        {holding.ask ? t("change") : t("publish")}
                      </button>
                      {holding.ask && <WithdrawButton target={{ tokenId: holding.tokenId }} preview={preview} onChange={onChange} />}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
          {mine && (
            <>
              <h2 className="display" style={{ margin: holdings.length > 0 ? "18px 0 0" : 0, fontSize: 18 }}>
                {t("yourOffer")}
              </h2>
              <div className="lines">
                <div>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span>
                      {usd(mine.price)} · {until(mine.expiresAt)}
                    </span>
                    <span className="small muted">
                      {mine.ready
                        ? t("offerActive")
                        : mine.missing === "time"
                          ? t("offerExpired")
                          : mine.missing === "balance"
                            ? t("offerNoBalance")
                            : mine.missing === "allowance"
                              ? t("offerNoAllowance")
                              : "…"}
                    </span>
                  </span>
                  <span style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    {mine.missing === "allowance" ? (
                      <ApproveOfferButton amount={mine.price} preview={preview} onChange={onChange} />
                    ) : (
                      <button type="button" className="btn btn-ghost mini" disabled={stopped} onClick={() => setOpen({ kind: "offer" })}>
                        {t("change")}
                      </button>
                    )}
                    <WithdrawButton target={{ design }} preview={preview} onChange={onChange} />
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {book && (
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: "1px solid var(--line)" }}>
          <div className="row">
            <h2 className="display" style={{ margin: 0, fontSize: 18 }}>
              {t("listedTitle")}
            </h2>
            <span className="small muted">{book.asks.length}</span>
          </div>
          {book.asks.length === 0 ? (
            <p className="small muted" style={{ margin: "8px 0 0" }}>
              {t("noAsk")}
            </p>
          ) : (
            <div className="lines">
              {book.asks.map((ask) => (
                <div key={ask.tokenId}>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span>
                      {t("edition")} {ask.tokenId} {ask.mine && <span className="tag">{t("yours")}</span>}
                    </span>
                    <span className="small muted">{until(ask.expiresAt)}</span>
                    {ask.storageFee > 0n && (
                      <span className="small muted">
                        {t("storageOwed")} {usd(ask.storageFee)}
                      </span>
                    )}
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                    <span style={{ fontWeight: 600 }}>{usd(ask.price)}</span>
                    {!ask.mine && (
                      <button
                        type="button"
                        className="btn btn-ghost mini"
                        disabled={stopped}
                        onClick={() => {
                          setOpen({ kind: "buy", ask });
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        {t("buy")}
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="row" style={{ marginTop: 22 }}>
            <h2 className="display" style={{ margin: 0, fontSize: 18 }}>
              {t("offersTitle")}
            </h2>
            <span className="small muted">{book.offers.length + (mine?.ready ? 1 : 0)}</span>
          </div>
          {book.offers.length === 0 && !mine?.ready ? (
            <p className="small muted" style={{ margin: "8px 0 0" }}>
              {t("noOffer")}
            </p>
          ) : (
            <div className="lines">
              {[...book.offers, ...(mine?.ready ? [mine] : [])]
                .sort((a, b) => (a.price < b.price ? 1 : a.price > b.price ? -1 : 0))
                .map((offer) => (
                  <div key={offer.bidder}>
                    <span style={{ fontWeight: 600 }}>
                      {usd(offer.price)} {offer.mine && <span className="tag">{t("yours")}</span>}
                    </span>
                    <span className="small muted">{until(offer.expiresAt)}</span>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      <section className="box steps" style={{ marginBottom: 8 }}>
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
      </section>
    </div>
  );
}
