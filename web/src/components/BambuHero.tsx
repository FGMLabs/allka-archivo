"use client";

import { useEffect, useRef, useState } from "react";

import { useLanguage } from "@/lib/i18n";

/**
 * Bambu waving from allka's workshop: a short silent loop at the top of the home page.
 *
 * The picture holds the place until the video plays. Whoever asked their device for less motion keeps the picture,
 * and the button plays it. The files live in public/bambu; ESTADO.md ("Portada con Bambu") says how they are made.
 */
export function BambuHero() {
  const { t } = useLanguage();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    // React leaves `muted` out of the page it sends, and browsers only start a video on their own when it is silent.
    player.muted = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A browser that refuses (a phone saving battery, for one) keeps the picture and the play button.
    player.play().catch(() => {});
  }, []);

  function toggle() {
    const player = video.current;
    if (!player) return;
    if (player.paused) player.play().catch(() => {});
    else player.pause();
  }

  return (
    <section className="bambu" aria-label="Bambu">
      <div className="bambu-frame">
        <video
          ref={video}
          muted
          loop
          playsInline
          preload="metadata"
          poster="/bambu/taller-saludo.jpg"
          width={1080}
          height={1350}
          aria-label={t("bambuVideo")}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        >
          <source src="/bambu/taller-saludo.webm" type="video/webm" />
          <source src="/bambu/taller-saludo.mp4" type="video/mp4" />
        </video>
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
      </div>
      <div className="bambu-text">
        <span className="small muted">{t("bambuEyebrow")}</span>
        <p className="display bambu-name">Bambu</p>
        <p className="soft">{t("bambuText")}</p>
      </div>
    </section>
  );
}
