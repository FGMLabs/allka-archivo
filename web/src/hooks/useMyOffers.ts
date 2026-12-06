"use client";

import { useReadContracts } from "wagmi";

import { mercadoAbi } from "@/abi/mercado";
import type { Design } from "@/catalog";
import { resaleDesigns } from "@/catalog/resale";
import { network } from "@/config/network";
import { useChainNow } from "@/hooks/useChainNow";
import { useWallet } from "@/lib/wallet";

/** An offer the connected wallet has open for a design. */
export interface OpenOffer {
  design: Design;
  price: bigint;
  expiresAt: number;
}

/**
 * The offers the connected wallet has open in every design of the catalog: made, not withdrawn and with time left.
 * An offer stays open even while the wallet lacks the money or the approval for it, and it can be taken again as
 * soon as the wallet has both: the pages warn about it before the wallet approves money for something else.
 *
 * Undefined while it is not known: the wallet is connected and the network has not answered about every design. The
 * pages do not let the wallet approve money until it is known.
 */
export function useMyOffers(): OpenOffer[] | undefined {
  const { address } = useWallet();
  const chainId = network.chain.id;
  const reads = useReadContracts({
    contracts: resaleDesigns.map(
      (design) =>
        ({
          address: network.contracts.mercado,
          abi: mercadoAbi,
          functionName: "bidOf",
          args: [design.contentHash, address ?? network.contracts.mercado],
          chainId,
        }) as const,
    ),
    query: { enabled: Boolean(address), refetchInterval: 10_000 },
  });
  const now = useChainNow();

  if (!address) return [];
  const answers = reads.data;
  if (answers === undefined || answers.some((read) => read.status !== "success")) return undefined;
  return resaleDesigns.flatMap((design, i) => {
    const bid = answers[i].result as { price: bigint; expiresAt: number };
    return bid.price > 0n && bid.expiresAt >= now ? [{ design, price: bid.price, expiresAt: bid.expiresAt }] : [];
  });
}
