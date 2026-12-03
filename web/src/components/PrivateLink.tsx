"use client";

import type { ReactNode } from "react";

/**
 * Opens a page of the block explorer that names a wallet or an operation. A button and not a link on purpose: the
 * address is not written in the page, so Google's script has nothing to read, whatever gets switched on in the
 * Analytics account (its "outbound clicks" option sends the address of every link that is tapped).
 */
export function PrivateLink({ url, children }: { url: string; children: ReactNode }) {
  return (
    <button type="button" role="link" className="small as-link" onClick={() => window.open(url, "_blank", "noopener,noreferrer")}>
      {children}
    </button>
  );
}
