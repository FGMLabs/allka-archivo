"use client";

import { useBlock } from "wagmi";

import { network } from "@/config/network";
import { useNow } from "@/hooks/useGarments";

/**
 * The network's clock, in seconds. The network is asked for its latest block once; from then on the difference
 * between its clock and the phone's carries the time forward, so a page left open does not keep asking. The public
 * nodes of the network answer a limited number of questions, shared by every visitor (see ESTADO.md), and what
 * decides whether a listing or an offer ran out is the contract, not this clock.
 *
 * It is the phone's clock while the network has not answered, and 0 until the page runs in the browser.
 */
export function useChainNow(): number {
  const phoneNow = useNow();
  const block = useBlock({
    chainId: network.chain.id,
    query: { staleTime: Infinity, refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false },
  });
  if (phoneNow === 0 || block.data === undefined) return phoneNow;
  // How far the network's clock was from the phone's at the moment the block was read.
  const ahead = Number(block.data.timestamp) - Math.floor(block.dataUpdatedAt / 1000);
  return phoneNow + ahead;
}
