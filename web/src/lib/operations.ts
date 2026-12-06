import type { Config } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";

import { network, RECEIPT_TIMEOUT_MS } from "@/config/network";

/**
 * Waits until the network confirms an operation this site sent, and says whether it was that operation.
 * A wallet can cancel a pending operation or put a different one in its place: the network then confirms the other
 * one. The same operation sent again with a higher fee still counts as the same.
 * Fails like the wait it wraps: when it takes too long, and when the contract refused the operation.
 */
export async function waitForOwn(config: Config, hash: `0x${string}`): Promise<boolean> {
  let own = true;
  await waitForTransactionReceipt(config, {
    hash,
    chainId: network.chain.id,
    timeout: RECEIPT_TIMEOUT_MS,
    onReplaced: ({ reason }) => {
      if (reason !== "repriced") own = false;
    },
  });
  return own;
}
