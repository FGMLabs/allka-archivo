import { currentDrop } from "@/catalog";
import { DropView } from "@/components/DropView";
import { HowItWorks } from "@/components/HowItWorks";
import { StoreScene } from "@/components/StoreScene";
import { storeFacts } from "@/lib/storeFacts";

export default async function Home() {
  const drop = currentDrop();
  // Read by the server from the store's public pages, at most once an hour. Visitors' phones only load the photos.
  const facts = await storeFacts();
  return (
    <>
      <StoreScene facts={facts} />
      {drop && <DropView drop={drop} />}
      <HowItWorks />
    </>
  );
}
