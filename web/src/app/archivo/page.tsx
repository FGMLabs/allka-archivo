import { ArchiveView } from "@/components/ArchiveView";
import { bambuReleased } from "@/config/bambu";
import { storeFacts } from "@/lib/storeFacts";

export default async function ArchivePage() {
  // Read by the server, at most once an hour. Visitors' phones only load the store's photos, and no one reads the
  // network to see the fitting room.
  const facts = await storeFacts();
  return (
    <div style={{ minHeight: "60vh" }}>
      <ArchiveView storeFacts={facts} bambu={bambuReleased()} />
    </div>
  );
}
