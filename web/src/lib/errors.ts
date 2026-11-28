import { BaseError, ContractFunctionRevertedError, InsufficientFundsError, UserRejectedRequestError } from "viem";

import type { TextKey } from "@/lib/i18n";

/** The contract errors a buyer can run into, and the message the site shows for each. */
const byErrorName: Record<string, TextKey> = {
  PriceNotAsExpected: "errorPriceChanged",
  DropNotAsExpected: "errorPriceChanged",
  AlreadySold: "errorAlreadySold",
  TokenIdAlreadyUsed: "errorAlreadySold",
  NotOnSale: "errorAlreadySold",
  NotOpenYet: "errorNotOpen",
  NotInSnapshot: "errorNotInSnapshot",
  EarlyPurchaseAlreadyMade: "errorEarlyAlreadyMade",
  ERC20InsufficientBalance: "errorNoBalance",
  ERC20InsufficientAllowance: "errorNoAllowance",
};

/** Turns what a wallet or the network answered into a message for the buyer. */
export function messageFor(error: unknown): TextKey {
  if (!(error instanceof BaseError)) return "errorGeneric";
  if (error.walk((e) => e instanceof UserRejectedRequestError)) return "errorRejected";
  if (error.walk((e) => e instanceof InsufficientFundsError)) return "errorNoGas";
  const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (reverted instanceof ContractFunctionRevertedError) {
    const name = reverted.data?.errorName;
    if (name && name in byErrorName) return byErrorName[name];
  }
  // Some wallets only pass the user's refusal as a code.
  const code = (error as { code?: number }).code ?? (error.cause as { code?: number } | undefined)?.code;
  if (code === 4001) return "errorRejected";
  return "errorGeneric";
}
