"use client";

import { resaleDesign, resalePreview } from "@/catalog/resale";

import { LiveDesignResale, LiveResaleIndex } from "./ResaleLive";
import { PreviewDesignResale, PreviewResaleIndex } from "./ResalePreview";

/** The resale's front page: read from the market, or the sample where the market with offers is not deployed yet. */
export function ResaleIndex() {
  return resalePreview ? <PreviewResaleIndex /> : <LiveResaleIndex />;
}

/** The resale of one design. */
export function DesignResale({ slug }: { slug: string }) {
  const design = resaleDesign(slug);
  if (!design) return null;
  return resalePreview ? <PreviewDesignResale design={design} /> : <LiveDesignResale design={design} />;
}
