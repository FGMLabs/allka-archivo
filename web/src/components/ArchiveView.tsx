"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useEffect, useState, type ReactNode } from "react";
import { formatEther } from "viem";
import { useBalance, useDisconnect, useReadContracts } from "wagmi";

import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import { catalog, dropOfGarment, garmentOf } from "@/catalog";
import { MIN_GAS, network } from "@/config/network";
import { formatUsd, shortAddress } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { loadNick, loadWorn, NICK_PATTERN, saveNick, saveWorn } from "@/lib/profile";

import { TestTokenButton } from "./TestTokenButton";
import { WalletGate } from "./WalletGate";
import { useWallet } from "@/lib/wallet";

const tokenIds = Object.keys(catalog.garments).map(Number);

/** If the 3D part fails (its code did not download, or the browser broke it), only the doll's box shows a message. */
class AvatarBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The 3D doll is only loaded on this page, and only in the browser. */
const AvatarStage = dynamic(() => import("./AvatarStage"), {
  ssr: false,
  loading: () => <div className="avatar-stage" />,
});

type Tab = "profile" | "wardrobe";

/**
 * The connected wallet's archive: the avatar on top, then the profile (nick and wallet) and the wardrobe (the pieces,
 * to wear, order or resell). The contract keeps no list per holder, so the catalog's numbers are checked.
 */
function Archive() {
  const { t, language } = useLanguage();
  const { address } = useWallet();
  const { disconnect } = useDisconnect();
  const [tab, setTab] = useState<Tab>("wardrobe");
  const [nick, setNick] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [worn, setWorn] = useState<number | null>(null);

  // What this phone keeps for this wallet.
  useEffect(() => {
    if (!address) return;
    const saved = loadNick(address);
    setNick(saved);
    setDraft(saved ?? "");
    setWorn(loadWorn(address));
  }, [address]);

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

  // The avatar only wears a piece this wallet still holds: one sold or claimed comes off.
  const wornNow = worn !== null && owned.includes(worn) ? worn : null;
  const look = wornNow === null ? null : (garmentOf(wornNow)?.look ?? null);

  const wear = (tokenId: number | null) => {
    setWorn(tokenId);
    if (address) saveWorn(address, tokenId);
  };
  const nickValid = NICK_PATTERN.test(draft);

  return (
    <>
      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 16 }}>
        <div className="row">
          <h1 className="display nick">{nick ?? t("noNick")}</h1>
          <span className="small muted">
            {reads.isLoading || readFailed ? t("loading") : `${owned.length} ${owned.length === 1 ? t("pieceOne") : t("piecesCount")}`}
          </span>
        </div>
        <AvatarBoundary fallback={<div className="avatar-stage"><span className="avatar-hint">{t("avatarUnsupported")}</span></div>}>
          <AvatarStage look={look} hint={t("avatarHint")} unsupported={t("avatarUnsupported")} />
        </AvatarBoundary>
        <span className="small muted">
          {wornNow === null ? t("baseDoll") : `${t("wearing")}: ${garmentOf(wornNow)?.name}`}
        </span>
      </section>

      <div className="tabs">
        {(["wardrobe", "profile"] as const).map((key) => (
          <button key={key} type="button" className="tab" aria-pressed={tab === key} onClick={() => setTab(key)}>
            {key === "wardrobe" ? t("wardrobe") : t("profile")}
          </button>
        ))}
      </div>

      {tab === "wardrobe" && (
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {readFailed && (
            <p className="small soft" role="status" style={{ margin: 0 }}>
              {t("readError")}
            </p>
          )}
          {!reads.isLoading && !readFailed && owned.length === 0 && (
            <p className="soft" style={{ margin: 0 }}>
              {t("wardrobeEmpty")} <Link href="/">{t("seePieces")}</Link>
            </p>
          )}
          <div className="wardrobe">
            {owned.map((tokenId) => {
              const garment = garmentOf(tokenId);
              const isWorn = wornNow === tokenId;
              return (
                <article key={tokenId} className="hanger" data-worn={isWorn}>
                  <div className="photo" style={{ padding: 0 }}>
                    <div className="swatch" style={{ background: garment?.look.color }} />
                  </div>
                  <span className="small muted">
                    {t("edition")} {tokenId} · {dropOfGarment(tokenId)?.title}
                  </span>
                  <Link href={`/prenda/${tokenId}`} className="small">
                    {garment?.name}
                  </Link>
                  <button type="button" className={isWorn ? "btn btn-ghost btn-block" : "btn btn-block"} onClick={() => wear(isWorn ? null : tokenId)}>
                    {isWorn ? t("takeOff") : t("wear")}
                  </button>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button type="button" className="btn btn-ghost" disabled title={t("soon")} style={{ flex: 1, fontSize: 13, padding: "10px 6px" }}>
                      {t("order")}
                    </button>
                    <button type="button" className="btn btn-ghost" disabled title={t("soon")} style={{ flex: 1, fontSize: 13, padding: "10px 6px" }}>
                      {t("resell")}
                    </button>
                  </div>
                  <span className="small muted">{t("soon")}</span>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {tab === "profile" && (
        <>
          <section className="section" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label htmlFor="nick" className="display" style={{ fontSize: 20 }}>
              {t("nick")}
            </label>
            <form
              className="field"
              onSubmit={(event) => {
                event.preventDefault();
                if (!address || !nickValid) return;
                saveNick(address, draft);
                setNick(draft);
              }}
            >
              <input
                id="nick"
                className="input"
                value={draft}
                maxLength={20}
                autoComplete="off"
                spellCheck={false}
                placeholder={t("nickPlaceholder")}
                onChange={(event) => setDraft(event.target.value.normalize("NFC").trim())}
              />
              <button type="submit" className="btn" disabled={!nickValid || draft === nick}>
                {t("saveNick")}
              </button>
            </form>
            <span className="small muted">{t("nickRules")}</span>
            <span className="small muted">{t("nickLocal")}</span>
            <button type="button" className="btn btn-ghost btn-block" disabled title={t("soon")}>
              {t("mintNick")} · {t("soon")}
            </button>
          </section>

          <section className="section" style={{ display: "flex", flexDirection: "column", gap: 10, borderTop: "1px solid var(--line)" }}>
            <span className="display" style={{ fontSize: 20 }}>
              {t("yourWallet")}
            </span>
            <span className="small soft">{address && shortAddress(address)}</span>
            <div className="row small">
              <span className="muted">{t("balance")}</span>
              <span>{balance === undefined ? "…" : `${formatUsd(balance, language)} USDT0`}</span>
            </div>
            <div className="row small">
              <span className="muted">{network.chain.nativeCurrency.symbol} (gas)</span>
              <span>
                {gas.data === undefined
                  ? "…"
                  : Number(formatEther(gas.data.value)).toLocaleString(language === "es" ? "es-AR" : "en-US", {
                      maximumFractionDigits: 4,
                    })}
              </span>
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
      )}
    </>
  );
}

export function ArchiveView() {
  const { t } = useLanguage();
  const { address, chainId } = useWallet();
  if (address && chainId === network.chain.id) return <Archive />;
  return (
    <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <h1 className="display" style={{ margin: 0, fontSize: 32, lineHeight: 1 }}>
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
