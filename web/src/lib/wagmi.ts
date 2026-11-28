import { createConfig, http } from "wagmi";
import { injected } from "wagmi/connectors";

import { network } from "@/config/network";

/**
 * Wallet connection for the browser. Reads go through the site's own `/api/rpc`, so they do not depend on the
 * network's public endpoint accepting requests from other sites. Transactions are always signed and sent by the
 * user's wallet.
 */
export function makeWagmiConfig() {
  const url = typeof window === "undefined" ? network.rpcUrl : `${window.location.origin}/api/rpc`;
  return createConfig({
    chains: [network.chain],
    connectors: [injected()],
    transports: { [network.chain.id]: http(url) },
    ssr: true,
  });
}
