"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useBalance, useConfig, useReadContracts } from "wagmi";
import { getBlock } from "wagmi/actions";

import { mercadoAbi } from "@/abi/mercado";
import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import type { Design } from "@/catalog";
import { MIN_GAS, network } from "@/config/network";
import { useMyOffers } from "@/hooks/useMyOffers";
import { useOperation } from "@/hooks/useOperation";
import { formatPrice, formatUsd } from "@/lib/format";
import { fill, useLanguage } from "@/lib/i18n";
import {
  bestOfferFor,
  cheapestFor,
  DURATIONS,
  MAX_DAYS,
  numbersOf,
  parsePrice,
  splitOf,
  type Ask,
  type DesignBook,
  type Holding,
  type Offer,
} from "@/lib/resale";
import { useWallet } from "@/lib/wallet";

import { PrivateLink } from "../PrivateLink";
import { TestTokenButton } from "../TestTokenButton";
import { WalletGate } from "../WalletGate";

/** The market's ABI plus the errors of the contracts it calls, so that every refusal can be explained. */
const marketAbi = [
  ...mercadoAbi,
  ...prendaAbi.filter((entry) => entry.type === "error"),
  ...testUsdt0Abi.filter((entry) => entry.type === "error"),
] as const;

const DAY = 86_400;

type Operation = ReturnType<typeof useOperation>;

/** What an operation is doing, and what went wrong with it. Nothing while it rests. */
function Progress({ operation }: { operation: Operation }) {
  const { t } = useLanguage();
  const { step, error, hash } = operation;
  const explorer = hash && network.explorerUrl && (
    <PrivateLink url={`${network.explorerUrl}/tx/${hash}`}>{t("seeTransaction")}</PrivateLink>
  );
  if (step === "slow") {
    return (
      <div className="notice" role="status" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span>{t("slowOperation")}</span>
        {explorer}
      </div>
    );
  }
  if (operation.busy) {
    return (
      <div className="notice" role="status" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span>{step === "checking" ? t("loading") : step === "wallet" ? t("waitingWallet") : t("waiting")}</span>
        {explorer}
      </div>
    );
  }
  if (error) {
    return (
      <p className="small soft" role="alert" style={{ margin: 0 }}>
        {t(error)}
      </p>
    );
  }
  return null;
}

/** In the preview the forms can be looked at, but the step that is signed with the wallet is not there. */
function Signed({ preview, children }: { preview: boolean; children: ReactNode }) {
  const { t } = useLanguage();
  if (preview) {
    return (
      <p className="notice" style={{ margin: 0 }}>
        {t("previewBlocked")}
      </p>
    );
  }
  return <WalletGate>{children}</WalletGate>;
}

/**
 * The buyer's side of a payment: balance, gas, and the approval of the exact amount for the market. Its children
 * (the button that pays) show only once the wallet has the amount and approved it.
 *
 * The approval is one number for everything the wallet does on the market. An offer the wallet left open, in any
 * design, can be taken again while that number covers it: before approving, the visitor is told about the offers
 * this approval would bring back. `offerFor` is the design whose own offer is being made, which is not one of them.
 */
function MoneyGate({ amount, offerFor, children }: { amount: bigint; offerFor?: Design; children: ReactNode }) {
  const { t, language } = useLanguage();
  const { address } = useWallet();
  const approval = useOperation();
  const openOffers = useMyOffers();
  const reads = useReadContracts({
    contracts: address
      ? ([
          {
            address: network.contracts.paymentToken,
            abi: testUsdt0Abi,
            functionName: "balanceOf",
            args: [address],
            chainId: network.chain.id,
          },
          {
            address: network.contracts.paymentToken,
            abi: testUsdt0Abi,
            functionName: "allowance",
            args: [address, network.contracts.mercado],
            chainId: network.chain.id,
          },
        ] as const)
      : [],
    query: { enabled: Boolean(address), refetchInterval: 10_000 },
  });
  const gas = useBalance({
    address,
    chainId: network.chain.id,
    query: { enabled: Boolean(address), refetchInterval: 15_000 },
  });

  const balance = reads.data?.[0]?.status === "success" ? (reads.data[0].result as bigint) : undefined;
  const allowance = reads.data?.[1]?.status === "success" ? (reads.data[1].result as bigint) : undefined;
  const noGas = gas.data !== undefined && gas.data.value < MIN_GAS;
  const enough = balance !== undefined && balance >= amount;
  const approved = allowance !== undefined && allowance >= amount;
  // Offers of other designs that today lack the approval and that this approval would cover. While the wallet's
  // offers are not known there is no approving: the warning below is the only notice the visitor gets.
  const revived = (openOffers ?? []).filter(
    (offer) => offer.design.slug !== offerFor?.slug && offer.price <= amount && allowance !== undefined && allowance < offer.price,
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="row small">
        <span className="muted">{t("balance")}</span>
        <span>{balance === undefined ? "…" : `${formatUsd(balance, language)} USDT0`}</span>
      </div>
      {noGas && (
        <p className="small soft" style={{ margin: 0 }}>
          {t("noGas")}{" "}
          {network.faucetUrl && (
            <a href={network.faucetUrl} target="_blank" rel="noreferrer">
              {t("faucet")}
            </a>
          )}
        </p>
      )}
      {balance !== undefined && !enough && (
        <>
          <p className="small soft" style={{ margin: 0 }}>
            {t("notEnough")}
          </p>
          <TestTokenButton disabled={noGas} onDone={() => void reads.refetch()} />
        </>
      )}
      {enough && !approved && !approval.busy && (
        <>
          {revived.length > 0 && (
            <p className="notice" role="status" style={{ margin: 0 }}>
              {fill(t("offersRevive"), {
                offers: revived.map((offer) => `${formatPrice(offer.price, language)} (${offer.design.name})`).join(", "),
              })}
            </p>
          )}
          <button
            type="button"
            className="btn btn-block"
            disabled={noGas || allowance === undefined || openOffers === undefined}
            onClick={async () => {
              await approval.run({
                address: network.contracts.paymentToken,
                abi: testUsdt0Abi,
                functionName: "approve",
                args: [network.contracts.mercado, amount],
              });
              await reads.refetch();
            }}
          >
            {`${t("approve")} ${formatUsd(amount, language)} USDT0`}
          </button>
          <p className="small muted" style={{ margin: 0 }}>
            {t("approveNote")}
          </p>
        </>
      )}
      <Progress operation={approval} />
      {enough && approved && !noGas && children}
    </div>
  );
}

/** The seller's side: the market needs the holder's permission over that one garment before it can deliver it. */
function PermissionGate({
  holding,
  onGranted,
  children,
}: {
  holding: Holding;
  onGranted: () => void;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const permission = useOperation();
  const [granted, setGranted] = useState(false);
  if (holding.approved || granted) return <>{children}</>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {!permission.busy && (
        <button
          type="button"
          className="btn btn-block"
          onClick={async () => {
            const done = await permission.run({
              address: network.contracts.prenda,
              abi: prendaAbi,
              functionName: "approve",
              args: [network.contracts.mercado, BigInt(holding.tokenId)],
            });
            if (done) {
              setGranted(true);
              onGranted();
            }
          }}
        >
          {t("givePermission")}
        </button>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t("permissionNote")}
      </p>
      <Progress operation={permission} />
    </div>
  );
}

/** How the price of a resale is split, from the seller's side. */
function Split({ price }: { price: bigint }) {
  const { t, language } = useLanguage();
  const { seller, royalty, fee } = splitOf(price);
  const usd = (amount: bigint) => formatPrice(amount, language);
  return (
    <div className="sum">
      <div>
        <span>{t("buyerPays")}</span>
        <span>{usd(price)}</span>
      </div>
      <div>
        <span>{t("brandShare")}</span>
        <span>− {usd(royalty)}</span>
      </div>
      <div>
        <span>{t("treasuryShare")}</span>
        <span>− {usd(fee)}</span>
      </div>
      <div>
        <span>{t("youGet")}</span>
        <span>{usd(seller)}</span>
      </div>
    </div>
  );
}

/** A price and how long it stays open: the two things a listing and an offer have in common. */
function PriceFields({
  text,
  onText,
  days,
  onDays,
  minPrice,
}: {
  text: string;
  onText: (text: string) => void;
  days: number;
  onDays: (days: number) => void;
  minPrice: bigint;
}) {
  const { t, language } = useLanguage();
  const price = parsePrice(text);
  const tooLow = price !== null && price < minPrice;
  return (
    <>
      <label className="label">
        <span className="display small">{t("priceLabel")}</span>
        <input
          className="input"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={text}
          onChange={(event) => onText(event.target.value)}
          aria-invalid={text !== "" && (price === null || tooLow)}
        />
      </label>
      {tooLow && (
        <span className="small soft" role="alert">
          {fill(t("minPriceNote"), { min: formatUsd(minPrice, language) })}
        </span>
      )}
      <div className="label">
        <span className="display small">{t("durationLabel")}</span>
        <div className="options">
          {DURATIONS.map((option) => (
            <button key={option} type="button" className="size" aria-pressed={days === option} onClick={() => onDays(option)}>
              {fill(t("daysCount"), { days: String(option) })}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

/**
 * The last moment a listing or an offer made now can be taken, counted from the network's own clock: the contract
 * refuses one that ends later than 30 days from its own time, and a phone's clock can be ahead. If the network
 * does not answer, the phone's clock is used with an hour less; the network then has the last word.
 */
function useDeadline() {
  const config = useConfig();
  return async (days: number): Promise<number> => {
    try {
      const block = await getBlock(config, { chainId: network.chain.id });
      return Number(block.timestamp) + days * DAY;
    } catch {
      return Math.floor(Date.now() / 1000) + days * DAY - 3600;
    }
  };
}

interface PanelProps {
  design: Design;
  book: DesignBook;
  preview: boolean;
  /** Something changed on the network: read the design's resale again. */
  onChange: () => void;
}

/** Buy a listed garment: approve the exact price, then buy. The price the buyer saw is part of the purchase. */
export function BuyPanel({ ask, preview, onChange }: Pick<PanelProps, "preview" | "onChange"> & { ask: Ask }) {
  const { t, language } = useLanguage();
  const purchase = useOperation();
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <div className="notice notice-strong" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span>{t("bought")}</span>
        <Link href="/archivo" className="btn btn-block">
          {t("goToArchive")}
        </Link>
      </div>
    );
  }
  return (
    <>
      <div className="row">
        <span className="display small">{fill(t("buyPiece"), { tokenId: String(ask.tokenId) })}</span>
        <span style={{ fontWeight: 600 }}>{formatPrice(ask.price, language)}</span>
      </div>
      {ask.storageFee > 0n && (
        <span className="small soft">{fill(t("askStorage"), { fee: formatUsd(ask.storageFee, language) })}</span>
      )}
      <Signed preview={preview}>
        <MoneyGate amount={ask.price}>
          {!purchase.busy && purchase.step !== "slow" && (
            <button
              type="button"
              className="btn btn-block"
              onClick={async () => {
                const bought = await purchase.run({
                  address: network.contracts.mercado,
                  abi: marketAbi,
                  functionName: "buy",
                  args: [BigInt(ask.tokenId), ask.price],
                });
                if (bought) setDone(true);
                onChange();
              }}
            >
              {`${t("buy")} · US$ ${formatUsd(ask.price, language)}`}
            </button>
          )}
          <Progress operation={purchase} />
        </MoneyGate>
      </Signed>
    </>
  );
}

/** Leave an offer for the design: no money moves until a holder takes it. */
export function OfferPanel({ design, book, preview, onChange }: PanelProps) {
  const { t, language } = useLanguage();
  const offering = useOperation();
  const deadline = useDeadline();
  const [text, setText] = useState("");
  // An offer is a standing commitment: a week unless the visitor chooses longer.
  const [days, setDays] = useState<number>(DURATIONS[0]);
  const [done, setDone] = useState(false);

  const price = parsePrice(text);
  const valid = price !== null && price >= book.minPrice;
  const cheapest = cheapestFor(book);
  const numbers = numbersOf(design.tokenIds);
  // With the list of the design full of offers that can be taken, a new one has to beat the lowest of them.
  const toBeat = book.full?.beat;
  const beaten = toBeat === undefined || (price !== null && price > toBeat);

  if (done) {
    return (
      <p className="notice notice-strong" style={{ margin: 0 }}>
        {t("offerDone")}
      </p>
    );
  }
  return (
    <>
      <span className="display small">{t("offerTitle")}</span>
      <PriceFields text={text} onText={setText} days={days} onDays={setDays} minPrice={book.minPrice} />
      {valid && cheapest && price >= cheapest.price && (
        <span className="small" role="status">
          {fill(t("betterBuy"), { price: formatUsd(cheapest.price, language) })}
        </span>
      )}
      {valid && !beaten && toBeat !== undefined && (
        <span className="small" role="alert">
          {fill(t("offerListFull"), { price: formatUsd(toBeat, language) })}
        </span>
      )}
      <span className="small soft">{t("offerNote")}</span>
      <span className="small soft">
        {numbers.first === numbers.last
          ? fill(t("offerNumber"), { first: String(numbers.first) })
          : fill(t("offerNumbers"), { first: String(numbers.first), last: String(numbers.last) })}
        {book.storageCeiling > 0n && ` ${fill(t("offerStorage"), { max: formatUsd(book.storageCeiling, language) })}`}
      </span>
      {valid && beaten && (
        <Signed preview={preview}>
          <MoneyGate amount={price} offerFor={design}>
            {!offering.busy && offering.step !== "slow" && (
              <button
                type="button"
                className="btn btn-block"
                onClick={async () => {
                  const placed = await offering.run({
                    address: network.contracts.mercado,
                    abi: marketAbi,
                    functionName: "bid",
                    args: [
                      design.contentHash,
                      price,
                      await deadline(days),
                      // The offer accepts the garments of this design as they are today: these numbers, with
                      // storage that can cost what the storage of this design can cost, and no more.
                      book.storageCeiling,
                      numbers.first,
                      numbers.last,
                      // The offer this one changes, as the page shows it: none, or the visitor's own. If it was
                      // taken or changed in the meantime the market refuses, instead of adding a second offer.
                      book.myOffer?.price ?? 0n,
                    ],
                  });
                  if (placed) setDone(true);
                  onChange();
                }}
              >
                {fill(t("offerAt"), { price: formatUsd(price, language) })}
              </button>
            )}
            <Progress operation={offering} />
          </MoneyGate>
        </Signed>
      )}
    </>
  );
}

/** Put a garment on sale at a price, or change the price of one that is already on sale. */
export function ListPanel({ book, preview, onChange, holding }: Omit<PanelProps, "design"> & { holding: Holding }) {
  const { t, language } = useLanguage();
  const listing = useOperation();
  const deadline = useDeadline();
  const [text, setText] = useState("");
  const [days, setDays] = useState<number>(MAX_DAYS);
  const [done, setDone] = useState(false);

  const price = parsePrice(text);
  const valid = price !== null && price >= book.minPrice;
  const offer = bestOfferFor(book, holding);

  if (done) {
    return (
      <p className="notice notice-strong" style={{ margin: 0 }}>
        {t("listedDone")}
      </p>
    );
  }
  return (
    <>
      <span className="display small">{fill(t("listPiece"), { tokenId: String(holding.tokenId) })}</span>
      <PriceFields text={text} onText={setText} days={days} onDays={setDays} minPrice={book.minPrice} />
      {valid && <Split price={price} />}
      {valid && offer && price <= offer.price && (
        <span className="small" role="status">
          {fill(t("betterSell"), { price: formatUsd(offer.price, language) })}
        </span>
      )}
      {valid && (
        <Signed preview={preview}>
          <PermissionGate holding={holding} onGranted={onChange}>
            {!listing.busy && listing.step !== "slow" && (
              <button
                type="button"
                className="btn btn-block"
                onClick={async () => {
                  const listed = await listing.run({
                    address: network.contracts.mercado,
                    abi: marketAbi,
                    functionName: "list",
                    args: [BigInt(holding.tokenId), price, await deadline(days)],
                  });
                  if (listed) setDone(true);
                  onChange();
                }}
              >
                {fill(t("publishAt"), { price: formatUsd(price, language) })}
              </button>
            )}
            <Progress operation={listing} />
          </PermissionGate>
        </Signed>
      )}
    </>
  );
}

/** Sell a garment right now to the best offer that accepts it. The price the seller saw is part of the sale. */
export function SellPanel({
  preview,
  onChange,
  holding,
  offer,
}: Pick<PanelProps, "preview" | "onChange"> & { holding: Holding; offer: Offer }) {
  const { t, language } = useLanguage();
  const sale = useOperation();
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <p className="notice notice-strong" style={{ margin: 0 }}>
        {fill(t("soldDone"), { amount: formatUsd(splitOf(offer.price).seller, language) })}
      </p>
    );
  }
  return (
    <>
      <span className="display small">{fill(t("sellPiece"), { tokenId: String(holding.tokenId) })}</span>
      <Split price={offer.price} />
      {holding.ask && <span className="small soft">{t("listingWithdrawn")}</span>}
      <Signed preview={preview}>
        <PermissionGate holding={holding} onGranted={onChange}>
          {!sale.busy && sale.step !== "slow" && (
            <button
              type="button"
              className="btn btn-block"
              onClick={async () => {
                const sold = await sale.run(
                  {
                    address: network.contracts.mercado,
                    abi: marketAbi,
                    functionName: "acceptBid",
                    args: [BigInt(holding.tokenId), offer.bidder, offer.price],
                  },
                  // Here the one who pays is the bidder: a lack of money is theirs, not the seller's.
                  { errorNoBalance: "errorOfferUnfunded", errorNoAllowance: "errorOfferUnfunded" },
                );
                if (sold) setDone(true);
                onChange();
              }}
            >
              {fill(t("sellAt"), { price: formatUsd(offer.price, language) })}
            </button>
          )}
          <Progress operation={sale} />
        </PermissionGate>
      </Signed>
    </>
  );
}

/**
 * A small button for an offer that stopped showing because the wallet's approval went below its price, as happens
 * after a purchase: it approves the price of the offer again.
 */
export function ApproveOfferButton({ amount, preview, onChange }: Pick<PanelProps, "preview" | "onChange"> & { amount: bigint }) {
  const { t } = useLanguage();
  const approval = useOperation();
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
      <button
        type="button"
        className="btn mini"
        disabled={preview || approval.busy}
        onClick={async () => {
          await approval.run({
            address: network.contracts.paymentToken,
            abi: testUsdt0Abi,
            functionName: "approve",
            args: [network.contracts.mercado, amount],
          });
          onChange();
        }}
      >
        {approval.busy ? "…" : t("approve")}
      </button>
      {approval.error && (
        <span className="small soft" role="alert">
          {t(approval.error)}
        </span>
      )}
    </span>
  );
}

/** A small button that withdraws the visitor's own listing or offer. */
export function WithdrawButton({
  target,
  preview,
  onChange,
}: Pick<PanelProps, "preview" | "onChange"> & { target: { tokenId: number } | { design: Design } }) {
  const { t } = useLanguage();
  const withdrawal = useOperation();
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
      <button
        type="button"
        className="btn btn-ghost mini"
        disabled={preview || withdrawal.busy}
        onClick={async () => {
          if ("tokenId" in target) {
            await withdrawal.run({
              address: network.contracts.mercado,
              abi: marketAbi,
              functionName: "cancel",
              args: [BigInt(target.tokenId)],
            });
          } else {
            await withdrawal.run({
              address: network.contracts.mercado,
              abi: marketAbi,
              functionName: "cancelBid",
              args: [target.design.contentHash],
            });
          }
          onChange();
        }}
      >
        {withdrawal.busy ? "…" : t("withdraw")}
      </button>
      {withdrawal.error && (
        <span className="small soft" role="alert">
          {t(withdrawal.error)}
        </span>
      )}
    </span>
  );
}
