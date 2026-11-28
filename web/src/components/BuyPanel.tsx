"use client";

import Link from "next/link";
import { useState } from "react";
import { useConfig, useConnection, useReadContracts, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";

import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import { ventaAbi } from "@/abi/venta";
import { network } from "@/config/network";
import { messageFor } from "@/lib/errors";
import { formatUsd } from "@/lib/format";
import { useLanguage, type TextKey } from "@/lib/i18n";
import type { OnChainGarment, SaleStatus } from "@/lib/sale";

import { TestTokenButton } from "./TestTokenButton";
import { WalletGate } from "./WalletGate";

/** The sale contract's ABI plus the errors of the contracts it calls, so that every refusal can be explained. */
const buyAbi = [
  ...ventaAbi,
  ...prendaAbi.filter((entry) => entry.type === "error"),
  ...testUsdt0Abi.filter((entry) => entry.type === "error"),
] as const;

type Step = "idle" | "approving" | "buying" | "done";

/** Approve the exact price, then buy. Shown under the garment once a wallet is connected on the right network. */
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
  const { address } = useConnection();
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<TextKey | null>(null);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);

  const funds = useReadContracts({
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
        ] as const)
      : [],
    query: { enabled: Boolean(address), refetchInterval: 10_000 },
  });
  const balance = funds.data?.[0]?.status === "success" ? (funds.data[0].result as bigint) : undefined;
  const allowance = funds.data?.[1]?.status === "success" ? (funds.data[1].result as bigint) : undefined;

  if (step === "done") {
    return (
      <div className="notice notice-strong" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <span>{t("bought")}</span>
        {txHash && network.explorerUrl && (
          <a href={`${network.explorerUrl}/tx/${txHash}`} target="_blank" rel="noreferrer" className="small">
            {t("seeTransaction")}
          </a>
        )}
        <Link href="/archivo" className="btn btn-block">
          {t("goToArchive")}
        </Link>
      </div>
    );
  }

  if (status.kind === "sold" || status.kind === "closed" || status.kind === "notListed") {
    return <p className="notice">{t("soldOrClosed")}</p>;
  }
  if (status.kind === "upcoming") return <p className="notice">{t("notOpenYet")}</p>;
  if (status.kind === "early") return <p className="notice">{t("earlyWindow")}</p>;

  const price = garment.price;
  const enough = balance !== undefined && balance >= price;
  const approved = allowance !== undefined && allowance >= price;
  const busy = step === "approving" || step === "buying";

  async function approve() {
    setError(null);
    setStep("approving");
    try {
      const hash = await writeContractAsync({
        address: network.contracts.paymentToken,
        abi: testUsdt0Abi,
        functionName: "approve",
        args: [network.contracts.venta, price],
        chainId: network.chain.id,
      });
      await waitForTransactionReceipt(config, { hash, chainId: network.chain.id });
      await funds.refetch();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setStep("idle");
    }
  }

  async function buy() {
    setError(null);
    setStep("buying");
    try {
      const hash = await writeContractAsync({
        address: network.contracts.venta,
        abi: buyAbi,
        functionName: "buy",
        // The drop the buyer saw and the price they expect: if either changed, the contract refuses.
        args: [BigInt(tokenId), garment.dropId, price, []],
        chainId: network.chain.id,
      });
      setTxHash(hash);
      const receipt = await waitForTransactionReceipt(config, { hash, chainId: network.chain.id });
      if (receipt.status !== "success") throw new Error("reverted");
      setStep("done");
      onBought();
    } catch (e) {
      setError(messageFor(e));
      setStep("idle");
    }
  }

  return (
    <WalletGate>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="row small">
          <span className="muted">{t("balance")}</span>
          <span>{balance === undefined ? "…" : `${formatUsd(balance, language)} USDT0`}</span>
        </div>
        {balance !== undefined && !enough && (
          <>
            <p className="small soft" style={{ margin: 0 }}>
              {t("notEnough")}
            </p>
            <TestTokenButton onDone={() => void funds.refetch()} />
          </>
        )}
        {enough && !approved && (
          <>
            <button type="button" className="btn btn-block" disabled={busy} onClick={approve}>
              {step === "approving" ? t("waiting") : `${t("approve")} ${formatUsd(price, language)} USDT0`}
            </button>
            <p className="small muted" style={{ margin: 0 }}>
              {t("approveNote")}
            </p>
          </>
        )}
        {enough && approved && (
          <button type="button" className="btn btn-block" disabled={busy} onClick={buy}>
            {step === "buying" ? t("waiting") : `${t("buy")} · US$ ${formatUsd(price, language)}`}
          </button>
        )}
        {error && (
          <p className="small soft" role="alert" style={{ margin: 0 }}>
            {t(error)}
          </p>
        )}
      </div>
    </WalletGate>
  );
}
