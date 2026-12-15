import type { Metadata } from "next";

import { StoreScene } from "@/components/StoreScene";
import { storeFacts } from "@/lib/storeFacts";

export const metadata: Metadata = {
  title: "La tienda de Bambu · Allka Archivo",
  // A test: kept out of search engines until the owner decides.
  robots: { index: false, follow: false },
};

export default async function StorePage() {
  // Read by the server from the store's public pages, at most once an hour. Visitors' phones only load the photos.
  const facts = await storeFacts();
  return <StoreScene facts={facts} />;
}
