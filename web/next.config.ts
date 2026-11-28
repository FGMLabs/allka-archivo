import path from "node:path";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The site lives in web/ inside the contracts repository, which has its own package-lock.json: the site's root is this folder.
  turbopack: { root: path.resolve(import.meta.dirname) },
};

export default nextConfig;
