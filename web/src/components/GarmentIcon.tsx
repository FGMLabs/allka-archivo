import type { Pattern, WearableKind } from "@/catalog/fittingRoom";

/** Flat drawings of each kind of piece, in its color, for the fitting room cards until each piece has real photos. */
const SHAPES: Record<WearableKind, string> = {
  tee: "M30 22 L44 16 Q50 24 56 16 L70 22 L86 38 L75 48 L68 42 L68 86 L32 86 L32 42 L25 48 L14 38 Z",
  tank: "M37 14 L44 14 Q50 30 56 14 L63 14 L64 34 Q71 44 69 56 L69 86 L31 86 L31 56 Q29 44 36 34 Z",
  hoodie:
    "M32 24 Q50 4 68 24 L86 40 L88 82 L78 82 L76 50 L70 46 L70 88 L30 88 L30 46 L24 50 L22 82 L12 82 L14 40 Z",
  jacket: "M32 20 L44 16 L50 22 L56 16 L68 20 L86 40 L88 82 L78 82 L76 50 L70 46 L70 88 L30 88 L30 46 L24 50 L22 82 L12 82 L14 40 Z",
  backpack: "M30 26 Q30 18 38 18 L62 18 Q70 18 70 26 L72 84 Q72 90 66 90 L34 90 Q28 90 28 84 Z",
  shorts: "M26 24 L74 24 L78 78 L55 78 L50 46 L45 78 L22 78 Z",
};

export function GarmentIcon({
  kind,
  color,
  accent,
  pattern,
}: {
  kind: WearableKind;
  color: string;
  accent: string;
  pattern?: Pattern;
}) {
  const id = `fill-${kind}-${pattern ?? "plain"}`;
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style={{ display: "block" }}>
      {pattern === "camo" && (
        <defs>
          <pattern id={id} width="40" height="40" patternUnits="userSpaceOnUse">
            <rect width="40" height="40" fill="#6b6a45" />
            <ellipse cx="8" cy="10" rx="9" ry="5" fill="#2c3020" />
            <ellipse cx="28" cy="24" rx="10" ry="6" fill="#4b4f2f" />
            <ellipse cx="14" cy="32" rx="7" ry="4" fill="#8a7d55" />
            <ellipse cx="34" cy="6" rx="6" ry="4" fill="#1b1d14" />
          </pattern>
        </defs>
      )}
      <path d={SHAPES[kind]} fill={pattern === "camo" ? `url(#${id})` : color} stroke="#5a5a5a" strokeWidth="1.2" />
      {kind === "backpack" && (
        <>
          <path d="M40 18 Q40 8 50 8 Q60 8 60 18" fill="none" stroke="#5a5a5a" strokeWidth="3" />
          <rect x="36" y="56" width="28" height="18" rx="4" fill="none" stroke="#2c3020" strokeWidth="2" />
        </>
      )}
      {kind === "jacket" && <line x1="50" y1="22" x2="50" y2="88" stroke={accent} strokeWidth="1.5" />}
      {kind === "hoodie" && <rect x="38" y="66" width="24" height="10" rx="2" fill="none" stroke={accent} strokeOpacity="0.5" />}
      {kind === "tank" && pattern === "rib" &&
        [38, 44, 50, 56, 62].map((x) => <line key={x} x1={x} y1="40" x2={x} y2="84" stroke="#ffffff" strokeOpacity="0.08" />)}
      {(kind === "tee" || kind === "hoodie" || kind === "tank") && (
        <text x="50" y="44" textAnchor="middle" fontFamily="Archivo Variable, Arial Narrow, sans-serif" fontWeight="800" fontSize="9" fill={accent}>
          allka
        </text>
      )}
    </svg>
  );
}
