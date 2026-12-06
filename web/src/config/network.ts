import { defineChain, type Address, type Chain } from "viem";
import { confluxESpaceTestnet } from "viem/chains";

/**
 * Which deployment the site talks to. `testnet` is the Conflux eSpace testnet deployment of 28/11/2026. `local` is a
 * Hardhat node on this computer, for development: its addresses come from environment variables, because they
 * change every time the node starts.
 */
export type NetworkName = "testnet" | "local";

export interface Network {
  name: NetworkName;
  chain: Chain;
  /** The JSON-RPC endpoint the site's server forwards read requests to. */
  rpcUrl: string;
  explorerUrl: string | null;
  /** Whether the test token can be minted from the site. Only on test networks. */
  testToken: boolean;
  /** Where to get test CFX for gas, on test networks. */
  faucetUrl: string | null;
  /**
   * Whether `contracts.mercado` is the market with the share of the brand and with offers to buy a design. Where it
   * is not there yet, the resale pages show sample data and nothing can be signed from them.
   */
  resale: boolean;
  contracts: {
    prenda: Address;
    venta: Address;
    mercado: Address;
    paymentToken: Address;
  };
}

// A local node has no multicall contract unless one is put there (scripts/local-multicall.ts). With it, and with its
// address in this variable, the site reads from the local node in batches, as it does from the public networks.
const localMulticall = process.env.NEXT_PUBLIC_LOCAL_MULTICALL;

const localChain = defineChain({
  id: 31337,
  name: "Hardhat local",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: ["http://127.0.0.1:8545"] } },
  testnet: true,
  ...(localMulticall
    ? { contracts: { multicall3: { address: required(localMulticall, "NEXT_PUBLIC_LOCAL_MULTICALL") } } }
    : {}),
});

const networks: Record<NetworkName, () => Network> = {
  testnet: () => ({
    name: "testnet",
    chain: confluxESpaceTestnet,
    rpcUrl: process.env.RPC_URL ?? confluxESpaceTestnet.rpcUrls.default.http[0],
    explorerUrl: "https://evmtestnet.confluxscan.org",
    testToken: confluxESpaceTestnet.testnet === true,
    faucetUrl: "https://efaucet.confluxnetwork.org/",
    // The market below is the first one (2% to the treasury, no offers to buy). Once the new one is deployed with
    // ignition/modules/ReplaceMarket.ts, its address goes below and this becomes true.
    resale: false,
    contracts: {
      prenda: "0xB547516c3E028b9eF74d17Da0919DCa60C5bB5BF",
      venta: "0x5eC50edaa37B336dF0C5b609c8a1Bd68FC3B0a8B",
      mercado: "0xeD6Db0aF1F92d437D0d4dD2080bC5f9c9FEEB7A0",
      paymentToken: "0x6c9398E39B7db291f360f1dd58E0222247DB041B",
    },
  }),
  local: () => ({
    name: "local",
    chain: localChain,
    rpcUrl: process.env.RPC_URL ?? "http://127.0.0.1:8545",
    // There is no explorer for a local node; the tests name one to see how the site links to it.
    explorerUrl: process.env.NEXT_PUBLIC_LOCAL_EXPLORER ?? null,
    testToken: localChain.testnet === true,
    faucetUrl: null,
    resale: true,
    contracts: {
      prenda: required(process.env.NEXT_PUBLIC_LOCAL_PRENDA, "NEXT_PUBLIC_LOCAL_PRENDA"),
      venta: required(process.env.NEXT_PUBLIC_LOCAL_VENTA, "NEXT_PUBLIC_LOCAL_VENTA"),
      mercado: required(process.env.NEXT_PUBLIC_LOCAL_MERCADO, "NEXT_PUBLIC_LOCAL_MERCADO"),
      paymentToken: required(process.env.NEXT_PUBLIC_LOCAL_TOKEN, "NEXT_PUBLIC_LOCAL_TOKEN"),
    },
  }),
};

function required(value: string | undefined, name: string): Address {
  if (!value || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new Error(`${name} must be set to a contract address to use the local network`);
  }
  return value as Address;
}

const selected = (process.env.NEXT_PUBLIC_NETWORK ?? "testnet") as NetworkName;
if (!(selected in networks)) {
  throw new Error(`Unknown NEXT_PUBLIC_NETWORK "${selected}": use "testnet" or "local"`);
}

/** The deployment this build of the site talks to. */
export const network: Network = networks[selected]();

// The test-token button must never exist on a network that is not a test network.
if (network.testToken && network.chain.testnet !== true) {
  throw new Error(`The test token is enabled on ${network.chain.name}, which is not a test network`);
}

/** The test token and USDT0 both have 6 decimals. */
export const TOKEN_DECIMALS = 6;

/** Below this much of the network's coin (0.01 CFX) a wallet cannot pay the gas of an approval and a purchase. */
export const MIN_GAS = 10_000_000_000_000_000n;

/** How long to wait for the network to confirm a transaction before pointing to the explorer. */
export const RECEIPT_TIMEOUT_MS = 180_000;
