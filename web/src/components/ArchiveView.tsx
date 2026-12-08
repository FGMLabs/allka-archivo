"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { formatEther } from "viem";
import { useBalance, useDisconnect, useReadContracts } from "wagmi";

import { prendaAbi } from "@/abi/prenda";
import { testUsdt0Abi } from "@/abi/testUsdt0";
import { catalog, dropOfGarment, garmentOf } from "@/catalog";
import { resalePathOf } from "@/catalog/resale";
import {
  lookOf,
  storeWearables,
  wearableById,
  wearableOfToken,
  wearables,
  type Outfit,
  type Slot,
  type Wearable,
} from "@/catalog/fittingRoom";
import {
  dollarsOf,
  photoFor,
  smallPhoto,
  STORE_PIECES,
  storeLinkOf,
  type StoreFacts,
  type StorePieceId,
} from "@/catalog/store";
import { MIN_GAS, network } from "@/config/network";
import { track } from "@/lib/analytics";
import { formatUsd, shortAddress } from "@/lib/format";
import { fill, useLanguage, type TextKey } from "@/lib/i18n";
import { clearOutfit, hasOutfit, loadNick, loadOutfit, NICK_PATTERN, saveNick, saveOutfit } from "@/lib/profile";
import { useWallet } from "@/lib/wallet";

import type { AvatarController, AvatarMove } from "./AvatarStage";
import { CharacterPicker } from "./CharacterPicker";
import { GarmentIcon } from "./GarmentIcon";
import { PrivateLink } from "./PrivateLink";
import { TestTokenButton } from "./TestTokenButton";
import { WalletGate } from "./WalletGate";

const tokenIds = Object.keys(catalog.garments).map(Number);
/** The store drops in the fitting room, in the order of the store's home page. */
const STORE_DROPS = [...new Set(storeWearables.map((wearable) => wearable.drop))];
const PESOS = new Intl.NumberFormat("es-AR");
const SLOTS: { slot: Slot; label: TextKey }[] = [
  { slot: "top", label: "slotTop" },
  { slot: "bottom", label: "slotBottom" },
  { slot: "accessory", label: "slotAccessory" },
];
const MOVES: { move: AvatarMove; label: TextKey }[] = [
  { move: "wave", label: "wave" },
  { move: "spin", label: "spin" },
  { move: "jump", label: "jump" },
];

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

type Tab = "fitting" | "wardrobe" | "profile";

/**
 * Mi archivo: the avatar on top, with its moves and a photo button, then three tabs. The fitting room works for
 * anyone; the wardrobe and the profile need a connected wallet. The outfit and the nick are kept on this phone.
 */
export function ArchiveView({
  storeFacts,
  bambu,
}: {
  /** Name, photos and price of each store garment, read by the server from allka.com.ar. */
  storeFacts: Record<StorePieceId, StoreFacts>;
  /** Whether Bambu was released. Until then he is a locked silhouette next to the doll. */
  bambu: boolean;
}) {
  const { t, language } = useLanguage();
  const { address, chainId } = useWallet();
  const { disconnect } = useDisconnect();
  const connected = Boolean(address && chainId === network.chain.id);
  const owner = connected && address ? address : "guest";

  const [tab, setTab] = useState<Tab>("fitting");
  const [outfit, setOutfit] = useState<Outfit>({});
  const [nick, setNick] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<{ url: string; file: File } | null>(null);
  const [shooting, setShooting] = useState(false);
  const [avatarReady, setAvatarReady] = useState(false);
  const controller = useRef<AvatarController | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // What this phone keeps for this wallet, or for a visitor.
  useEffect(() => {
    let loaded = loadOutfit(owner);
    // A visitor who connects a wallet that never had a look keeps the one they built; it moves to that wallet.
    if (owner !== "guest" && !hasOutfit(owner) && hasOutfit("guest")) {
      loaded = loadOutfit("guest");
      saveOutfit(owner, loaded);
      clearOutfit("guest");
    }
    setOutfit(loaded);
    const saved = owner === "guest" ? null : loadNick(owner);
    setNick(saved);
    setDraft(saved ?? "");
  }, [owner]);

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
    query: { enabled: connected, refetchInterval: 15_000 },
  });
  const gas = useBalance({ address, chainId: network.chain.id, query: { enabled: connected, refetchInterval: 15_000 } });

  // ownerOf fails for a number that has no NFT (never sold, or already claimed): those are not the holder's.
  const owned = connected
    ? tokenIds.filter((tokenId, i) => {
        const read = reads.data?.[i];
        return read?.status === "success" && (read.result as string).toLowerCase() === address?.toLowerCase();
      })
    : [];
  const balanceRead = reads.data?.[tokenIds.length];
  const balance = balanceRead?.status === "success" ? (balanceRead.result as bigint) : undefined;
  // balanceOf never reverts: if it failed, the network did not answer, and the empty list would be wrong.
  const readFailed = connected && (reads.isError || balanceRead?.status === "failure");
  const lowGas = gas.data !== undefined && gas.data.value < MIN_GAS;
  const nickValid = NICK_PATTERN.test(draft);

  const change = (next: Outfit) => {
    setOutfit(next);
    saveOutfit(owner, next);
  };
  const isOn = (wearable: Wearable) => outfit[wearable.slot]?.id === wearable.id;
  // Putting a piece on counts once; changing its color while it is on does not.
  // From the wardrobe the piece is not named: it would say what this wallet has.
  const put = (wearable: Wearable, color: number, origin: "fitting" | "wardrobe") => {
    if (!isOn(wearable)) {
      if (origin === "wardrobe") track("try_on", { slot: wearable.slot, origin });
      else track("try_on", { piece: wearable.id, slot: wearable.slot, origin: wearable.store ? "store" : "fitting" });
    }
    change({ ...outfit, [wearable.slot]: { id: wearable.id, color } });
  };
  const wearWith = (wearable: Wearable, color: number) => put(wearable, color, "fitting");
  const toggle = (wearable: Wearable, color = 0, origin: "fitting" | "wardrobe" = "fitting") => {
    if (isOn(wearable) && outfit[wearable.slot]?.color === color) {
      const next = { ...outfit };
      delete next[wearable.slot];
      change(next);
    } else {
      put(wearable, color, origin);
    }
  };
  // A piece that is not this wallet's says it is only being tried on, also in the photo.
  const worn = SLOTS.flatMap(({ slot }) => {
    const chosen = outfit[slot];
    const wearable = chosen && wearableById(chosen.id);
    if (!wearable) return [];
    const mine = wearable.tokenId !== undefined && owned.includes(wearable.tokenId);
    return [mine ? wearable.name[language] : `${wearable.name[language]} (${t("trying")})`];
  });
  const tryingSomething = worn.some((name) => name.endsWith(`(${t("trying")})`));

  // The photo's picture lives in memory until it is replaced, closed or the page is left.
  useEffect(() => {
    if (!photo) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPhoto(null);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      URL.revokeObjectURL(photo.url);
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [photo]);

  async function takePhoto() {
    if (shooting) return;
    const shot = controller.current?.snapshot();
    if (!shot) return;
    setShooting(true);
    await Promise.all([
      document.fonts.load('900 96px "Archivo Variable"'),
      document.fonts.load('600 28px "IBM Plex Mono"'),
    ]).catch(() => {});
    const out = document.createElement("canvas");
    out.width = 1080;
    out.height = 1350;
    const context = out.getContext("2d");
    if (!context) return;
    context.fillStyle = "#000";
    context.fillRect(0, 0, out.width, out.height);
    const scale = Math.min(1000 / shot.width, 960 / shot.height);
    const w = shot.width * scale;
    const h = shot.height * scale;
    context.drawImage(shot, (out.width - w) / 2, 170, w, h);
    context.fillStyle = "#fff";
    context.font = '900 92px "Archivo Variable", "Arial Narrow", sans-serif';
    context.textBaseline = "top";
    context.fillText("ALLKA ARCHIVO", 60, 56);
    context.font = '900 72px "Archivo Variable", "Arial Narrow", sans-serif';
    context.fillText((nick ?? (connected ? t("noNick") : t("guest"))).toUpperCase(), 60, 1150, 960);
    context.fillStyle = "#a3a3a3";
    context.font = '600 28px "IBM Plex Mono", monospace';
    context.fillText(worn.length ? worn.join(" · ") : t("baseDoll"), 60, 1240, 960);
    context.fillText(tryingSomething ? `${t("fittingRoom")} · ${window.location.host}` : window.location.host, 60, 1286, 960);
    out.toBlob((blob) => {
      setShooting(false);
      if (!blob) return;
      const name = `allka-archivo-${(nick ?? "avatar").replace(/[^\p{L}\p{N}_.-]/gu, "")}.png`;
      setPhoto({ url: URL.createObjectURL(blob), file: new File([blob], name, { type: "image/png" }) });
      track("photo_taken", {});
    }, "image/png");
  }

  const closePhoto = () => setPhoto(null);

  const canShare =
    photo !== null && typeof navigator !== "undefined" && "canShare" in navigator && navigator.canShare({ files: [photo.file] });

  return (
    <>
      <section className="section" style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 16 }}>
        <div className="row">
          <h1 className="display nick">{nick ?? (connected ? t("noNick") : t("guest"))}</h1>
          <span className="small muted">
            {!connected
              ? t("myArchive")
              : reads.isLoading || readFailed
                ? t("loading")
                : `${owned.length} ${owned.length === 1 ? t("pieceOne") : t("piecesCount")}`}
          </span>
        </div>
        <AvatarBoundary
          fallback={
            <div className="avatar-stage">
              <span className="avatar-hint">{t("avatarUnsupported")}</span>
            </div>
          }
        >
          <AvatarStage
            outfit={lookOf(outfit)}
            hint={t("avatarHint")}
            unsupported={t("avatarUnsupported")}
            controller={controller}
            onReady={setAvatarReady}
          />
        </AvatarBoundary>
        <CharacterPicker bambu={bambu} />
        <div className="moves">
          {MOVES.map(({ move, label }) => (
            <button
              key={move}
              type="button"
              className="btn btn-ghost"
              disabled={!avatarReady}
              onClick={() => {
                controller.current?.play(move);
                track("avatar_move", { move });
              }}
            >
              {t(label)}
            </button>
          ))}
          <button type="button" className="btn" disabled={!avatarReady || shooting} onClick={() => void takePhoto()}>
            {t("photo")}
          </button>
        </div>
        <span className="small muted">{worn.length ? `${t("wearing")}: ${worn.join(" · ")}` : t("baseDoll")}</span>
      </section>

      {photo && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={t("photo")}>
          {/* A picture made on this phone, shown from memory. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt={worn.join(", ") || t("baseDoll")} />
          <div style={{ display: "flex", gap: 8 }}>
            {canShare && (
              <button
                type="button"
                className="btn"
                style={{ flex: 1 }}
                onClick={() => {
                  track("photo_share", { method: "share" });
                  void navigator.share({ files: [photo.file], title: "Allka Archivo" }).catch(() => {});
                }}
              >
                {t("share")}
              </button>
            )}
            <a
              className="btn btn-ghost"
              style={{ flex: 1 }}
              href={photo.url}
              download={photo.file.name}
              onClick={() => track("photo_share", { method: "download" })}
            >
              {t("download")}
            </a>
            <button ref={closeButton} type="button" className="btn btn-ghost" onClick={closePhoto}>
              {t("close")}
            </button>
          </div>
        </div>
      )}

      <div className="tabs">
        {(["fitting", "wardrobe", "profile"] as const).map((key) => (
          <button
            key={key}
            type="button"
            className="tab"
            aria-pressed={tab === key}
            onClick={() => {
              if (key !== tab) track("archive_tab", { tab: key });
              setTab(key);
            }}
          >
            {key === "fitting" ? t("fittingRoom") : key === "wardrobe" ? t("wardrobe") : t("profile")}
          </button>
        ))}
      </div>

      {tab === "fitting" && (
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <p className="small muted" style={{ margin: 0 }}>
            {t("fittingNote")}
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="row">
              <h2 className="display" style={{ margin: 0, fontSize: 22 }}>
                {t("fromStore")}
              </h2>
              <span className="tag">ALLKA.COM.AR</span>
            </div>
            <p className="notice" style={{ margin: 0 }}>
              {t("storeNote")}
            </p>
            {STORE_DROPS.map((drop) => (
              <div key={drop} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span className="display small muted">{drop}</span>
                <div className="wardrobe">
                  {storeWearables
                    .filter((wearable) => wearable.drop === drop)
                    .map((wearable) => {
                      const id = wearable.store as StorePieceId;
                      const facts = storeFacts[id] ?? STORE_PIECES[id].fallback;
                      const on = isOn(wearable);
                      const color = on ? (outfit[wearable.slot]?.color ?? 0) : 0;
                      const photo = photoFor(facts.photos, wearable.colors[color]?.photoWord);
                      return (
                        <article key={wearable.id} className="hanger" data-worn={on}>
                          <div className="photo store-photo">
                            {photo && (
                              // A photo of the allka store, from its own image server.
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={smallPhoto(photo)} alt={facts.name} loading="lazy" decoding="async" />
                            )}
                          </div>
                          <span className="small">{facts.name}</span>
                          <span className="store-price">
                            <strong>US$ {dollarsOf(facts.pricePesos)}</strong>
                            <span className="small muted">
                              {facts.inStock
                                ? fill(t("pesosAtStore"), { price: `$${PESOS.format(facts.pricePesos)}` })
                                : t("outOfStock")}
                            </span>
                          </span>
                          {wearable.colors.length > 1 && (
                            <div className="colors">
                              {wearable.colors.map((option, index) => (
                                <button
                                  key={option.name.es}
                                  type="button"
                                  className="color"
                                  aria-label={option.name[language]}
                                  aria-pressed={on && color === index}
                                  style={{ background: option.color }}
                                  onClick={() => wearWith(wearable, index)}
                                />
                              ))}
                            </div>
                          )}
                          <button
                            type="button"
                            className={on ? "btn btn-ghost btn-block" : "btn btn-block"}
                            onClick={() => toggle(wearable, color)}
                          >
                            {on ? t("takeOff") : t("tryOn")}
                          </button>
                          <a
                            className="btn btn-ghost btn-block store-link"
                            href={storeLinkOf(STORE_PIECES[id].slug)}
                            target="_blank"
                            rel="noopener"
                            onClick={() => track("store_click", { piece: wearable.id })}
                          >
                            {facts.inStock ? t("buyAtStore") : t("seeAtStore")} ↗
                          </a>
                        </article>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>

          <h2 className="display" style={{ margin: 0, fontSize: 22 }}>
            {t("fromArchive")}
          </h2>
          {SLOTS.map(({ slot, label }) => {
            const items = wearables.filter((wearable) => wearable.slot === slot && !wearable.store);
            if (items.length === 0) return null;
            return (
              <div key={slot} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <span className="display small muted">{t(label)}</span>
                <div className="wardrobe">
                  {items.map((wearable) => {
                    const on = isOn(wearable);
                    const color = on ? (outfit[slot]?.color ?? 0) : 0;
                    const mine = wearable.tokenId !== undefined && owned.includes(wearable.tokenId);
                    return (
                      <article key={wearable.id} className="hanger" data-worn={on}>
                        <div className="photo garment-photo">
                          <GarmentIcon
                            kind={wearable.kind}
                            color={wearable.colors[color]?.color ?? "#777"}
                            accent={wearable.colors[color]?.accent ?? "#fff"}
                            pattern={wearable.pattern}
                          />
                        </div>
                        <span className="small muted">{wearable.drop}</span>
                        <span className="small">{wearable.name[language]}</span>
                        {wearable.colors.length > 1 && (
                          <div className="colors">
                            {wearable.colors.map((option, index) => (
                              <button
                                key={option.name.es}
                                type="button"
                                className="color"
                                aria-label={option.name[language]}
                                aria-pressed={on && color === index}
                                style={{ background: option.color }}
                                onClick={() => wearWith(wearable, index)}
                              />
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          className={on ? "btn btn-ghost btn-block" : "btn btn-block"}
                          onClick={() => toggle(wearable, color)}
                        >
                          {on ? t("takeOff") : t("tryOn")}
                        </button>
                        {mine ? (
                          <span className="small">{t("yours")}</span>
                        ) : wearable.tokenId !== undefined ? (
                          // Whether it is still for sale is said on its page: the fitting room does not read the network.
                          <Link href={`/prenda/${wearable.tokenId}`} className="btn btn-ghost btn-block">
                            {t("seePiece")} →
                          </Link>
                        ) : (
                          <span className="small muted">{t("comingSoon")}</span>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {tab === "wardrobe" && (
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {!connected ? (
            <>
              <p className="small muted" style={{ margin: 0 }}>
                {t("connectToSee")}
              </p>
              <WalletGate>{null}</WalletGate>
            </>
          ) : (
            <>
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
                  const wearable = wearableOfToken(tokenId);
                  const on = wearable ? isOn(wearable) : false;
                  return (
                    <article key={tokenId} className="hanger" data-worn={on}>
                      <div className="photo garment-photo">
                        {garment && <GarmentIcon kind={garment.look.kind} color={garment.look.color} accent={garment.look.accent} />}
                      </div>
                      <span className="small muted">
                        {t("edition")} {tokenId} · {dropOfGarment(tokenId)?.title}
                      </span>
                      <Link href={`/prenda/${tokenId}`} className="small">
                        {garment?.name}
                      </Link>
                      {wearable && (
                        <button
                          type="button"
                          className={on ? "btn btn-ghost btn-block" : "btn btn-block"}
                          onClick={() => toggle(wearable, 0, "wardrobe")}
                        >
                          {on ? t("takeOff") : t("wear")}
                        </button>
                      )}
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="btn btn-ghost" disabled title={t("soon")} style={{ flex: 1, fontSize: 13, padding: "10px 6px" }}>
                          {t("order")}
                        </button>
                        <Link href={resalePathOf(tokenId)} className="btn btn-ghost" style={{ flex: 1, fontSize: 13, padding: "10px 6px" }}>
                          {t("resell")}
                        </Link>
                      </div>
                      <span className="small muted">
                        {t("order")}: {t("soon").toLowerCase()}
                      </span>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {tab === "profile" && !connected && (
        <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <p className="small muted" style={{ margin: 0 }}>
            {t("connectToSee")}
          </p>
          <WalletGate>{null}</WalletGate>
        </section>
      )}

      {tab === "profile" && connected && (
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
                // That a nick was saved, not the nick.
                track("nick_saved", {});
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
              <PrivateLink url={`${network.explorerUrl}/address/${address}`}>{t("seeOnExplorer")}</PrivateLink>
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
