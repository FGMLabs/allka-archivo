"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  dollarsOf,
  smallPhoto,
  STORE_ORIGIN,
  STORE_PIECE_IDS,
  STORE_PIECES,
  type StoreFacts,
  type StorePieceId,
} from "@/catalog/store";
import { useLanguage } from "@/lib/i18n";

/** Visits from here are told apart from the fitting room's in the store's own Analytics. */
const LINK_TAGS = "utm_source=allka_archivo&utm_medium=tienda";

type Spot = "rack" | "form" | "bambu";

/** Where each thing is in the picture (1920 x 1080), in percent: worked out from the scene's camera in Blender. */
const SPOTS: { id: Spot; x: number; y: number }[] = [
  { id: "form", x: 25.1, y: 52 },
  { id: "bambu", x: 50, y: 58 },
  { id: "rack", x: 65.8, y: 52 },
];

type Sheet = { kind: "rack" } | { kind: "piece"; id: StorePieceId } | { kind: "form" };

/**
 * Bambu's store: his workshop as one picture with things to tap. The rack opens the allka store's garments (each one
 * in detail, with the link to buy it in allka.com.ar), the dress form leads to the Archivo's unique pieces, and Bambu
 * says hello. On a phone the picture is wider than the screen and is moved with a finger.
 */
export function StoreScene({ facts }: { facts: Record<StorePieceId, StoreFacts> }) {
  const { t, language } = useLanguage();
  const scroller = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const cards = useRef(new Map<StorePieceId, HTMLButtonElement>());
  const lastPiece = useRef<StorePieceId | null>(null);
  const moved = useRef(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [hello, setHello] = useState(false);
  const [hint, setHint] = useState(true);
  const [wider, setWider] = useState(true);

  // On a phone, start with Bambu in the middle of the screen; on a computer the whole workshop fits. Worked out again
  // when the screen turns or the window changes size, until the visitor has moved the picture themselves.
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const fit = () => {
      setWider(box.scrollWidth > box.clientWidth + 1);
      if (!moved.current) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    };
    fit();
    const watcher = new ResizeObserver(fit);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, []);

  // Next keeps this page in the document, hidden, while the visitor is on another one. An open sheet would still be
  // there (and could block the page on some phones), so it is closed on the way out.
  useLayoutEffect(() => {
    const box = dialog.current;
    return () => {
      if (box?.open) box.close();
    };
  }, []);

  // When the sheet changes from the rack to a garment and back, the focus goes to where the visitor now is.
  useEffect(() => {
    if (sheet?.kind === "piece") back.current?.focus();
    else if (sheet?.kind === "rack" && lastPiece.current) cards.current.get(lastPiece.current)?.focus();
  }, [sheet]);

  function touched() {
    moved.current = true;
    setHint(false);
  }

  function open(next: Sheet) {
    lastPiece.current = null;
    setSheet(next);
    touched();
    const box = dialog.current;
    if (box && !box.open) box.showModal();
  }

  function tap(spot: Spot) {
    if (spot === "bambu") {
      setHello((shown) => !shown);
      touched();
    } else {
      open(spot === "rack" ? { kind: "rack" } : { kind: "form" });
    }
  }

  function showPiece(id: StorePieceId) {
    lastPiece.current = id;
    setSheet({ kind: "piece", id });
  }

  const number = new Intl.NumberFormat(language === "es" ? "es-AR" : "en-US");
  const piece = sheet?.kind === "piece" ? facts[sheet.id] ?? STORE_PIECES[sheet.id].fallback : undefined;
  const photos = piece ? [...new Set(piece.photos)] : [];

  return (
    <section className="tienda" aria-labelledby="tienda-title">
      <div className="tienda-scroll" ref={scroller} onPointerDown={touched} onWheel={touched}>
        <div className="tienda-scene">
          <img src="/tienda/taller.webp" alt={t("tiendaScene")} width={1920} height={1080} draggable={false} />
          {SPOTS.map((spot) => (
            <button
              key={spot.id}
              type="button"
              className="tienda-spot"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              onClick={() => tap(spot.id)}
              aria-label={t(spot.id === "rack" ? "tiendaRackLabel" : spot.id === "form" ? "tiendaFormLabel" : "tiendaBambuLabel")}
              aria-haspopup={spot.id === "bambu" ? undefined : "dialog"}
              aria-expanded={spot.id === "bambu" ? hello : undefined}
            >
              <span className="tienda-spot-label">
                {t(spot.id === "rack" ? "tiendaRack" : spot.id === "form" ? "tiendaForm" : "tiendaBambu")}
              </span>
            </button>
          ))}
          {hello && (
            <p className="tienda-bubble" aria-hidden="true">
              {t("tiendaHello")}
            </p>
          )}
          {hint && <span className="tienda-hint">{t(wider ? "tiendaHint" : "tiendaHintWide")}</span>}
        </div>
      </div>
      {/* Always in the page, so screen readers say Bambu's hello when it appears. */}
      <p className="sr-only" role="status">
        {hello ? t("tiendaHello") : ""}
      </p>

      <div className="section tienda-text">
        <span className="small muted">{t("bambuEyebrow")}</span>
        <h2 id="tienda-title" className="display" style={{ margin: 0, fontSize: 32 }}>
          {t("tiendaTitle")}
        </h2>
        <p className="soft" style={{ margin: 0 }}>
          {t("tiendaIntro")}
        </p>
      </div>

      <dialog
        ref={dialog}
        className="tienda-sheet"
        aria-labelledby="tienda-sheet-title"
        onClose={() => setSheet(null)}
        onClick={(event) => {
          // A tap on the dark area around the sheet closes it.
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="tienda-sheet-head">
          {sheet?.kind === "piece" ? (
            <button ref={back} type="button" className="tienda-icon" onClick={() => setSheet({ kind: "rack" })} aria-label={t("tiendaBack")}>
              ←
            </button>
          ) : (
            <span />
          )}
          <h2 id="tienda-sheet-title" className="display" style={{ margin: 0, fontSize: 20 }}>
            {sheet?.kind === "form" ? t("tiendaFormTitle") : sheet?.kind === "piece" && piece ? piece.name : t("tiendaRackTitle")}
          </h2>
          <button type="button" className="tienda-icon" onClick={() => dialog.current?.close()} aria-label={t("tiendaClose")}>
            ✕
          </button>
        </div>

        {/* A new body for each view, so it starts at the top. */}
        <div className="tienda-sheet-body" key={sheet?.kind === "piece" ? sheet.id : sheet?.kind ?? "none"}>
          {sheet?.kind === "rack" && (
            <>
              <p className="soft" style={{ margin: 0 }}>
                {t("tiendaRackText")}
              </p>
              <div className="tienda-grid">
                {STORE_PIECE_IDS.map((id) => {
                  const shown = facts[id] ?? STORE_PIECES[id].fallback;
                  const photo = shown.photos[0];
                  return (
                    <button
                      key={id}
                      ref={(node) => {
                        if (node) cards.current.set(id, node);
                        else cards.current.delete(id);
                      }}
                      type="button"
                      className="tienda-card"
                      onClick={() => showPiece(id)}
                    >
                      <span className="tienda-card-photo">
                        {photo && <img src={smallPhoto(photo)} alt="" loading="lazy" decoding="async" />}
                      </span>
                      <span className="small">{shown.name}</span>
                      <strong>US$ {dollarsOf(shown.pricePesos)}</strong>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {sheet?.kind === "piece" && piece && (
            <>
              <div className="tienda-gallery">
                {photos.map((photo, index) => (
                  <img
                    key={photo}
                    src={photo}
                    alt={`${piece.name} · ${t("tiendaPhoto")} ${index + 1}`}
                    loading={index === 0 ? "eager" : "lazy"}
                    decoding="async"
                  />
                ))}
              </div>
              <div className="row" style={{ alignItems: "baseline" }}>
                <strong style={{ fontSize: 20 }}>US$ {dollarsOf(piece.pricePesos)}</strong>
                <span className="small muted tienda-pesos">
                  {t("tiendaPesos")} {number.format(piece.pricePesos)} {t("tiendaInStore")}
                </span>
              </div>
              {!piece.inStock && <span className="small">{t("tiendaOut")}</span>}
              <a
                className="btn btn-block"
                href={`${STORE_ORIGIN}/productos/${STORE_PIECES[sheet.id].slug}?${LINK_TAGS}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("tiendaBuy")}
              </a>
              <span className="small muted">{t("tiendaBuyNote")}</span>
            </>
          )}

          {sheet?.kind === "form" && (
            <>
              <p className="soft" style={{ margin: 0 }}>
                {t("tiendaFormText")}
              </p>
              <Link className="btn btn-block" href="/#piezas" onClick={() => dialog.current?.close()}>
                {t("tiendaFormButton")}
              </Link>
            </>
          )}
        </div>
      </dialog>
    </section>
  );
}
