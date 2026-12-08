"use client";

import { useLanguage } from "@/lib/i18n";

/**
 * Who wears the clothes: the doll, and next to it Bambu. Until the owner releases him, Bambu is only a black silhouette
 * with a lock: his 3D model is not in this public code until that day.
 */
export function CharacterPicker({ bambu }: { bambu: boolean }) {
  const { t } = useLanguage();
  return (
    <div className="characters" role="group" aria-label={t("character")}>
      <button type="button" className="character" aria-pressed="true">
        <DollMark />
        <span className="small">{t("doll")}</span>
      </button>
      <div className="character" aria-disabled="true" title={t("bambuLocked")}>
        <BambuSilhouette />
        <span className="small muted">{bambu ? "BAMBU" : t("bambuLocked")}</span>
      </div>
    </div>
  );
}

/** The doll, as a small sign. */
function DollMark() {
  return (
    <svg viewBox="0 0 60 60" width="44" height="44" aria-hidden="true">
      <circle cx="30" cy="16" r="10" fill="#d9d4cc" />
      <rect x="20" y="28" width="20" height="20" rx="8" fill="#d9d4cc" />
      <rect x="22" y="46" width="6" height="10" rx="3" fill="#bdb7ae" />
      <rect x="32" y="46" width="6" height="10" rx="3" fill="#bdb7ae" />
    </svg>
  );
}

/** Bambu in black: a round head with two round ears over a puffer jacket, as in his painting. Nothing more is shown. */
function BambuSilhouette() {
  return (
    <svg viewBox="0 0 60 60" width="44" height="44" aria-hidden="true">
      <circle cx="19" cy="9" r="6" fill="#000" />
      <circle cx="41" cy="9" r="6" fill="#000" />
      <circle cx="30" cy="19" r="12" fill="#000" />
      <path d="M14 34 Q30 26 46 34 L52 58 L8 58 Z" fill="#000" />
      <path d="M8 46 Q4 40 10 34 L16 36 Z M52 46 Q56 40 50 34 L44 36 Z" fill="#000" />
      <rect x="27" y="40" width="6" height="7" rx="1.5" fill="none" stroke="#8a8a8a" strokeWidth="1.5" />
      <path d="M28 40 v-2.5 a2 2 0 0 1 4 0 V40" fill="none" stroke="#8a8a8a" strokeWidth="1.5" />
    </svg>
  );
}
