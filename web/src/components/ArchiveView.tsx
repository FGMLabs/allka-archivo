"use client";

import Link from "next/link";
import { formatEther } from "viem";
import { useBalance, useConnection, useDisconnect, useReadContracts } from "wagmi";

import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import { catalog, dropOfGarment, garmentOf } from "@/catalog";
import { MIN_GAS, network } from "@/config/network";
import { formatUsd, shortAddress } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";

import { TestTokenButton } from "./TestTokenButton";
import { WalletGate } from "./WalletGate";

const tokenIds = Object.keys(catalog.garments).map(Number);

/** The connected wallet's pieces. The contract keeps no list per holder, so the catalog's numbers are checked. */
function Pieces() {
  const { t, language } = useLanguage();
  const { address } = useConnection();
  const { disconnect } = useDisconnect();

  const reads = useReadContracts({
    contracts: [
      ...tokenIds.map(
        (tokenId) =>
          ({
            address: network.contracts.prenda,
            abi: prendaAbi,
            functionName: "ownerOf",
            args: [BigInt(tokenId)],
            chainId: network.chain.id,
          }) as const,
      ),
      {
        address: network.contracts.paymentToken,
        abi: testUsdt0Abi,
        functionName: "balanceOf",
        args: [address ?? "0x0000000000000000000000000000000000000000"],
        chainId: network.chain.id,
      } as const,
    ],
    query: { enabled: Boolean(address), refetchInterval: 15_000 },
  });

  // ownerOf fails for a number that has no NFT (never sold, or already claimed): those are not the holder's.
  const owned = tokenIds.filter((tokenId, i) => {
    const read = reads.data?.[i];
    return read?.status === "success" && address && (read.result as string).toLowerCase() === address.toLowerCase();
  });
  const gas = useBalance({ address, chainId: network.chain.id, query: { enabled: Boolean(address), refetchInterval: 15_000 } });
  const balanceRead = reads.data?.[tokenIds.length];
  const balance = balanceRead?.status === "success" ? (balanceRead.result as bigint) : undefined;
  // balanceOf never reverts: if it failed, the network did not answer, and the empty list would be wrong.
  const readFailed = reads.isError || balanceRead?.status === "failure";
  const lowGas = gas.data !== undefined && gas.data.value < MIN_GAS;

  return (
    <>
      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 10, borderBottom: "1px solid var(--line)" }}>
        <h1 className="pixel" style={{ margin: 0, fontSize: 32, lineHeight: 1 }}>
          {t("myArchive")}
        </h1>
        <span className="small muted">
          {reads.isLoading || readFailed ? t("loading") : `${owned.length} ${t("piecesCount")}`}
        </span>
      </section>

      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {readFailed && (
          <p className="small soft" role="status" style={{ margin: 0 }}>
            {t("readError")}
          </p>
        )}
        {!reads.isLoading && !readFailed && owned.length === 0 && (
          <p className="soft" style={{ margin: 0 }}>
            {t("noPieces")} <Link href="/">{t("seePieces")}</Link>
          </p>
        )}
        {owned.map((tokenId) => (
          <article key={tokenId} className="piece">
            <div className="thumb scan" />
            <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
              <span className="pixel small muted">
                {t("edition")} {tokenId} · {dropOfGarment(tokenId)?.title}
              </span>
              <Link href={`/prenda/${tokenId}`}>{garmentOf(tokenId)?.name}</Link>
              <span className="small muted">{t("stored")}</span>
              <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <button type="button" className="btn" disabled title={t("soon")} style={{ fontSize: 12 }}>
                  {t("order")}
                </button>
                <button type="button" className="btn btn-ghost" disabled title={t("soon")} style={{ fontSize: 12 }}>
                  {t("resell")}
                </button>
              </div>
              <span className="small muted">{t("soon")}</span>
            </div>
          </article>
        ))}
      </section>

      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--line)" }}>
        <span className="pixel small">{t("yourWallet")}</span>
        <span className="small soft">{address && shortAddress(address)}</span>
        <div className="row small">
          <span className="muted">{t("balance")}</span>
          <span>{balance === undefined ? "…" : `${formatUsd(balance, language)} USDT0`}</span>
        </div>
        <div className="row small">
          <span className="muted">{network.chain.nativeCurrency.symbol} (gas)</span>
          <span>{gas.data === undefined ? "…" : Number(formatEther(gas.data.value)).toLocaleString(language === "es" ? "es-AR" : "en-US", { maximumFractionDigits: 4 })}</span>
        </div>
        {lowGas && network.faucetUrl && (
          <a href={network.faucetUrl} target="_blank" rel="noreferrer" className="small">
            {t("faucet")}
          </a>
        )}
        <TestTokenButton disabled={lowGas} onDone={() => void reads.refetch()} />
        {network.explorerUrl && address && (
          <a href={`${network.explorerUrl}/address/${address}`} target="_blank" rel="noreferrer" className="small">
            {t("seeOnExplorer")}
          </a>
        )}
        <button type="button" className="lang" style={{ alignSelf: "flex-start" }} onClick={() => disconnect()}>
          {t("disconnect")}
        </button>
      </section>
    </>
  );
}

export function ArchiveView() {
  const { t } = useLanguage();
  const { address, chainId } = useConnection();
  if (address && chainId === network.chain.id) return <Pieces />;
  return (
    <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <h1 className="pixel" style={{ margin: 0, fontSize: 32, lineHeight: 1 }}>
        {t("myArchive")}
      </h1>
      <p className="small muted" style={{ margin: 0 }}>
        {t("connectToSee")}
      </p>
      {/* Shows the connect or switch-network button; once connected this whole view shows the pieces instead. */}
      <WalletGate>{null}</WalletGate>
    </section>
  );
}
