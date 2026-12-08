"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useBalance, useConfig, useReadContracts, useWriteContract } from "wagmi";
import { simulateContract } from "wagmi/actions";

import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import { ventaAbi } from "@/abi/venta";
import { garmentOf } from "@/catalog";
import { resalePathOf } from "@/catalog/resale";
import { MIN_GAS, network } from "@/config/network";
import { purchaseId, saleOf, track } from "@/lib/analytics";
import { messageFor } from "@/lib/errors";
import { formatUsd } from "@/lib/format";
import { useLanguage, type TextKey } from "@/lib/i18n";
import { waitForOwn } from "@/lib/operations";
import type { OnChainGarment, SaleStatus } from "@/lib/sale";

import { PrivateLink } from "./PrivateLink";
import { TestTokenButton } from "./TestTokenButton";
import { WalletGate } from "./WalletGate";
import { useWallet } from "@/lib/wallet";

/** The sale contract's ABI plus the errors of the contracts it calls, so that every refusal can be explained. */
const buyAbi = [
  ...ventaAbi,
  ...prendaAbi.filter((entry) => entry.type === "error"),
  ...testUsdt0Abi.filter((entry) => entry.type === "error"),
] as const;

type Step = "idle" | "checking" | "approving" | "buying" | "slow" | "done";

const PENDING_KEY = "allka-archivo-pending-buy-";

function savePending(tokenId: number, hash: `0x${string}` | null) {
  try {
    if (hash) window.sessionStorage.setItem(PENDING_KEY + tokenId, hash);
    else window.sessionStorage.removeItem(PENDING_KEY + tokenId);
  } catch {
    // Not kept across a reload, but the purchase still goes on.
  }
}

/**
 * Purchases already counted for the measuring, since this page was loaded. The operation's hash is only the key
 * here and never leaves the phone: a purchase counts once, even if its panel was opened again while it confirmed.
 */
const counted = new Set<string>();

/** Pieces whose purchase was already counted as started, since this page was loaded. */
const begun = new Set<number>();

function loadPending(tokenId: number): `0x${string}` | null {
  try {
    const hash = window.sessionStorage.getItem(PENDING_KEY + tokenId);
    return hash && /^0x[0-9a-fA-F]{64}$/.test(hash) ? (hash as `0x${string}`) : null;
  } catch {
    return null;
  }
}

/**
 * Approve the exact price, then buy. Before each signature the site asks the network whether it would go through,
 * so the wallet only opens for an operation that can work. A purchase sent before a reload is picked up again.
 */
export function BuyPanel({
  tokenId,
  garment,
  status,
  onBought,
}: {
  tokenId: number;
  garment: OnChainGarment;
  status: SaleStatus;
  onBought: () => void;
}) {
  const { t, language } = useLanguage();
  const config = useConfig();
  const { address } = useWallet();
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<TextKey | null>(null);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  // What is measured about a purchase: the piece and its price. Never the wallet or the operation's hash.
  const sale = () => saleOf(tokenId, garmentOf(tokenId)?.name, garment.price);
  const begin = () => {
    if (begun.has(tokenId)) return;
    begun.add(tokenId);
    track("begin_checkout", sale());
  };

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
            args: [address, network.contracts.venta],
            chainId: network.chain.id,
          },
          {
            // Fails while nobody has the NFT; once it exists, says whether it is already this wallet's.
            address: network.contracts.prenda,
            abi: prendaAbi,
            functionName: "ownerOf",
            args: [BigInt(tokenId)],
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
  const owner = reads.data?.[2]?.status === "success" ? (reads.data[2].result as string) : undefined;
  const mine = Boolean(address && owner && owner.toLowerCase() === address.toLowerCase());

  /**
   * Waits for a purchase that was already sent. If the network is slow, the purchase stays saved and the panel keeps
   * showing it (with a button to check again) instead of offering to buy a second time.
   */
  async function follow(hash: `0x${string}`) {
    setTxHash(hash);
    setStep("buying");
    try {
      const own = await waitForOwn(config, hash);
      savePending(tokenId, null);
      if (!own) {
        // The wallet cancelled the purchase, or put another operation in its place, while it was pending: the
        // network confirmed that other one and nothing was bought.
        setTxHash(null);
        setError("errorReplaced");
        setStep("idle");
        track("checkout_error", { step: "wait", reason: "errorReplaced" });
        return;
      }
      setStep("done");
      // Counted once.
      if (!counted.has(hash)) {
        counted.add(hash);
        track("purchase", { ...sale(), transaction_id: purchaseId() });
      }
      onBought();
    } catch (e) {
      const message = messageFor(e);
      if (message === "slowTx") {
        setStep("slow");
      } else {
        savePending(tokenId, null);
        setError(message);
        setStep("idle");
        track("checkout_error", { step: "wait", reason: message });
      }
    } finally {
      void reads.refetch();
    }
  }

  // A purchase sent before the page was reloaded: wait for it again instead of offering to buy twice.
  useEffect(() => {
    const pending = loadPending(tokenId);
    if (pending) void follow(pending);
    // Only when the page opens for this garment.
  }, [tokenId]); // eslint-disable-line react-hooks/exhaustive-deps

  const price = garment.price;
  const busy = step === "checking" || step === "approving" || step === "buying";
  const explorerLink = txHash && network.explorerUrl && (
    <PrivateLink url={`${network.explorerUrl}/tx/${txHash}`}>{t("seeTransaction")}</PrivateLink>
  );
  const errorLine = error && (
    <p className="small soft" role="alert" style={{ margin: 0 }}>
      {t(error)}
    </p>
  );

  async function approve() {
    if (!address) return;
    setError(null);
    setTxHash(null);
    setStep("checking");
    begin();
    try {
      await simulateContract(config, {
        address: network.contracts.paymentToken,
        abi: testUsdt0Abi,
        functionName: "approve",
        args: [network.contracts.venta, price],
        account: address,
        chainId: network.chain.id,
      });
      setStep("approving");
      const hash = await writeContractAsync({
        address: network.contracts.paymentToken,
        abi: testUsdt0Abi,
        functionName: "approve",
        args: [network.contracts.venta, price],
        chainId: network.chain.id,
      });
      setTxHash(hash);
      const own = await waitForOwn(config, hash);
      if (own) {
        track("add_payment_info", sale());
      } else {
        // The approval was cancelled or replaced from the wallet: say so instead of silently asking again.
        setTxHash(null);
        setError("errorReplaced");
        track("checkout_error", { step: "approve", reason: "errorReplaced" });
      }
      await reads.refetch();
    } catch (e) {
      const message = messageFor(e);
      setError(message);
      track("checkout_error", { step: "approve", reason: message });
    } finally {
      setStep("idle");
    }
  }

  async function buy() {
    if (!address) return;
    setError(null);
    setTxHash(null);
    setStep("checking");
    begin();
    track("buy_click", { item_id: String(tokenId) });
    // The drop the buyer saw and the price they expect: if either changed, the contract refuses.
    const args = [BigInt(tokenId), garment.dropId, price, []] as const;
    try {
      await simulateContract(config, {
        address: network.contracts.venta,
        abi: buyAbi,
        functionName: "buy",
        args,
        account: address,
        chainId: network.chain.id,
      });
      setStep("buying");
      const hash = await writeContractAsync({
        address: network.contracts.venta,
        abi: buyAbi,
        functionName: "buy",
        args,
        chainId: network.chain.id,
      });
      savePending(tokenId, hash);
      void follow(hash);
    } catch (e) {
      // Refused before anything was sent: by the simulation or in the wallet.
      const message = messageFor(e);
      setError(message);
      setStep("idle");
      track("checkout_error", { step: "buy", reason: message });
    }
  }

  // 1. Bought, now or before.
  if (step === "done" || mine) {
    return (
      <div className="notice notice-strong" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span>{step === "done" ? t("bought") : t("alreadyYours")}</span>
        {explorerLink}
        <Link href="/archivo" className="btn btn-block">
          {t("goToArchive")}
        </Link>
      </div>
    );
  }

  // 2. Something in progress, whatever the refreshed status says meanwhile.
  if (step === "slow" && txHash) {
    return (
      <div className="notice" role="status" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span>{t("slowTx")}</span>
        {explorerLink}
        <button type="button" className="btn btn-ghost btn-block" onClick={() => void follow(txHash)}>
          {t("checkAgain")}
        </button>
      </div>
    );
  }
  if (busy) {
    return (
      <div className="notice" role="status" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span>{step === "checking" ? t("loading") : txHash ? t("waiting") : t("waitingWallet")}</span>
        {explorerLink}
      </div>
    );
  }

  // 3. Not on sale right now.
  const notice =
    status.kind === "sold" || status.kind === "closed" || status.kind === "notListed"
      ? t("soldOrClosed")
      : status.kind === "upcoming"
        ? t("notOpenYet")
        : status.kind === "early"
          ? t("earlyWindow")
          : status.kind === "paused"
            ? t("pausedNote")
            : null;
  if (notice) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <p className="notice" style={{ margin: 0 }}>
          {notice}
        </p>
        {status.kind === "sold" && (
          <Link href={resalePathOf(tokenId)} className="small">
            {t("lookInResale")}
          </Link>
        )}
        {errorLine}
        {error === "slowTx" && explorerLink}
      </div>
    );
  }

  // 4. On sale: connect, then money, then approve, then buy.
  const enough = balance !== undefined && balance >= price;
  const approved = allowance !== undefined && allowance >= price;
  const noGas = gas.data !== undefined && gas.data.value < MIN_GAS;

  return (
    <WalletGate>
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
        {enough && !approved && (
          <>
            <button type="button" className="btn btn-block" disabled={noGas} onClick={approve}>
              {`${t("approve")} ${formatUsd(price, language)} USDT0`}
            </button>
            <p className="small muted" style={{ margin: 0 }}>
              {t("approveNote")}
            </p>
          </>
        )}
        {enough && approved && (
          <button type="button" className="btn btn-block" disabled={noGas} onClick={buy}>
            {`${t("buy")} · US$ ${formatUsd(price, language)}`}
          </button>
        )}
        {errorLine}
        {error === "slowTx" && explorerLink}
      </div>
    </WalletGate>
  );
}
