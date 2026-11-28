import { currentDrop } from "@/catalog";
import { DropView } from "@/components/DropView";
import { HowItWorks } from "@/components/HowItWorks";

export default function Home() {
  const drop = currentDrop();
  return (
    <>
      {drop && <DropView drop={drop} />}
      <HowItWorks />
    </>
  );
}
