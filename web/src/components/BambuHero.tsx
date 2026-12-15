"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { useLanguage } from "@/lib/i18n";

const noSubscription = () => () => {};

/**
 * Bambu waving from allka's workshop: a short silent loop at the top of the home page.
 *
 * The picture holds the place until the video plays. Whoever asked their device for less motion keeps the picture,
 * and the button plays it. The files live in public/bambu; ESTADO.md ("Portada con Bambu") says how they are made.
 */
export function BambuHero() {
  const { t } = useLanguage();
  const video = useRef<HTMLVideoElement>(null);
  // What the visitor chose with the button: nothing until they tap it.
  const chosen = useRef<"play" | "pause" | null>(null);
  // The button appears only once the page can work it (not in the page the server sends).
  const working = useSyncExternalStore(noSubscription, () => true, () => false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Next keeps this page in the document, hidden, while the visitor is on another page, and runs this again when they
  // come back. A hidden video keeps playing (and spending battery), so it is paused on the way out.
  useLayoutEffect(() => {
    const player = video.current;
    if (!player) return;
    // Browsers only start a video on their own when it is silent.
    player.muted = true;
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const play = chosen.current ? chosen.current === "play" : !lessMotion;
    // A browser that refuses (a phone saving battery, for one) keeps the picture and the play button.
    if (play) player.play().catch(() => {});
    return () => player.pause();
  }, []);

  function toggle() {
    const player = video.current;
    if (!player) return;
    if (player.paused) {
      chosen.current = "play";
      player.play().catch(() => {});
    } else {
      chosen.current = "pause";
      player.pause();
    }
  }

  // Neither file could be loaded: the picture stays, and a button that does nothing goes away.
  function giveUp() {
    setFailed(true);
    setPlaying(false);
  }

  return (
    <section className="bambu" aria-label="Bambu">
      <div className="bambu-frame">
        <video
          ref={video}
          muted
          loop
          playsInline
          preload="none"
          poster="/bambu/taller-saludo.webp"
          width={1080}
          height={1350}
          aria-label={t("bambuVideo")}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={giveUp}
        >
          <source src="/bambu/taller-saludo.webm" type='video/webm; codecs="vp9"' />
          <source src="/bambu/taller-saludo.mp4" type='video/mp4; codecs="avc1.640028"' onError={giveUp} />
        </video>
        {working && !failed && (
          <button
            type="button"
            className="bambu-toggle"
            onClick={toggle}
            aria-label={playing ? t("pauseVideo") : t("playVideo")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
              {playing ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M4 2l10 6-10 6z" />}
            </svg>
          </button>
        )}
      </div>
      <div className="bambu-text">
        <span className="small muted">{t("bambuEyebrow")}</span>
        <p className="display bambu-name">Bambu</p>
        <p className="soft">{t("bambuText")}</p>
        <Link href="/tienda" className="btn bambu-store">
          {t("bambuStore")}
        </Link>
      </div>
    </section>
  );
}
