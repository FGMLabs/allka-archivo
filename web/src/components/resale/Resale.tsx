"use client";

import { resaleDesign } from "@/catalog/resale";

import { LiveDesignResale, LiveResaleIndex } from "./ResaleLive";

/** The resale's front page, read from the market. */
export function ResaleIndex() {
  return <LiveResaleIndex />;
}

/** The resale of one design. */
export function DesignResale({ slug }: { slug: string }) {
  const design = resaleDesign(slug);
  if (!design) return null;
  return <LiveDesignResale design={design} />;
}
