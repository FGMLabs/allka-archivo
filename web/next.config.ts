import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The site lives in web/ inside the contracts repository, which has its own package-lock.json: the site's root is this folder.
  turbopack: { root: path.resolve(import.meta.dirname) },
  poweredByHeader: false,
  // Bambu's store had its own page for an hour on 15/12/2026; it now opens the home page.
  redirects() {
    return [{ source: "/tienda", destination: "/", permanent: false }];
  },
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // No other site can show these pages inside a frame, so nobody can trick a tap on BUY or APPROVE.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
