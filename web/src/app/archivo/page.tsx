import { ArchiveView } from "@/components/ArchiveView";
import { bambuReleased } from "@/config/bambu";
import { storeFacts } from "@/lib/storeFacts";

export default async function ArchivePage() {
  // Read on the server, at most once an hour: visitors never read the store, nor the network, to see the fitting room.
  const facts = await storeFacts();
  return (
    <div style={{ minHeight: "60vh" }}>
      <ArchiveView storeFacts={facts} bambu={bambuReleased()} />
    </div>
  );
}
