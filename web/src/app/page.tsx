import { currentDrop } from "@/catalog";
import { BambuHero } from "@/components/BambuHero";
import { DropView } from "@/components/DropView";
import { HowItWorks } from "@/components/HowItWorks";

export default function Home() {
  const drop = currentDrop();
  return (
    <>
      <BambuHero />
      {drop && <DropView drop={drop} />}
      <HowItWorks />
    </>
  );
}
