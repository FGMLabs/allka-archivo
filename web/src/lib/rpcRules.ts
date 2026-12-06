import { decodeFunctionData, multicall3Abi, type Hex } from "viem";

/**
 * Which reads the site's relay (/api/rpc) lets through to the network. Kept apart from the relay so that the rules
 * can be tested on their own (tests/rpcRules.test.mjs).
 */
export interface CallRules {
  /** Addresses of the project's contracts, in lower case. */
  projectContracts: ReadonlySet<string>;
  /** Address of the network's multicall contract, in lower case, if it has one. */
  multicall?: string;
}

/**
 * Whether a read (`eth_call`) only touches what the site is allowed to read:
 *
 * - one of the project's contracts, directly;
 * - the multicall contract, to run a batch of reads (`aggregate3`) each of which is itself one of these two things
 *   and nothing else. Any other function of the multicall contract, a batch inside a batch included, would reach
 *   whatever contract the caller named;
 * - the multicall contract, to ask the balance of an account in the network's coin (`getEthBalance`). It is what
 *   `eth_getBalance` answers too, and it is how the site's libraries ask it when they batch reads.
 *
 * `to` comes in lower case.
 */
export function allowedCall(to: string, data: unknown, rules: CallRules): boolean {
  if (rules.projectContracts.has(to)) return true;
  if (rules.multicall === undefined || to !== rules.multicall || typeof data !== "string") return false;
  try {
    const call = decodeFunctionData({ abi: multicall3Abi, data: data as Hex });
    if (call.functionName === "getEthBalance") return true;
    if (call.functionName !== "aggregate3") return false;
    const [inner] = call.args as readonly [readonly { target: string; callData: Hex }[]];
    return (
      inner.length > 0 &&
      inner.every(({ target, callData }) => {
        const address = target.toLowerCase();
        return rules.projectContracts.has(address) || (address === rules.multicall && isBalanceQuestion(callData));
      })
    );
  } catch {
    return false;
  }
}

/** Whether the data of a call to the multicall contract asks for the balance of an account, and nothing else. */
function isBalanceQuestion(callData: Hex): boolean {
  try {
    return decodeFunctionData({ abi: multicall3Abi, data: callData }).functionName === "getEthBalance";
  } catch {
    return false;
  }
}
