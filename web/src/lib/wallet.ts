"use client";

import { useSyncExternalStore } from "react";
import { useConnection } from "wagmi";

const noSubscription = () => () => {};

/**
 * False on the server and while React is matching the server's HTML, true afterwards. Parts of a page can be matched
 * after the wallet has already reconnected, so anything that depends on the wallet waits for this.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/**
 * The wallet connection, seen as disconnected until this part of the page has been matched with the server's HTML.
 * Without this, a page opened with a wallet already connected shows different content than the server sent.
 */
export function useWallet() {
  const connection = useConnection();
  const hydrated = useHydrated();
  if (hydrated) return connection;
  return {
    ...connection,
    address: undefined,
    addresses: undefined,
    chain: undefined,
    chainId: undefined,
    connector: undefined,
    isConnected: false,
    isConnecting: false,
    isDisconnected: false,
    isReconnecting: true,
    status: "reconnecting" as const,
  };
}
