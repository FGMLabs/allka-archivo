import {
  BaseError,
  ContractFunctionRevertedError,
  InsufficientFundsError,
  UserRejectedRequestError,
  WaitForTransactionReceiptTimeoutError,
} from "viem";

import type { TextKey } from "@/lib/i18n";

/** The contract errors a buyer or a seller can run into, and the message the site shows for each. */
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
  EnforcedPause: "errorPaused",
  // The resale market.
  NotListed: "errorListingGone",
  ListingExpired: "errorListingGone",
  ListingNoLongerValid: "errorListingGone",
  NoBid: "errorOfferGone",
  BidExpired: "errorOfferGone",
  StorageCeilingAboveBid: "errorOfferStorage",
  TokenOutsideBid: "errorOfferNumber",
  BidListFull: "errorOfferListFull",
  BidNotFunded: "errorOfferListFull",
  BidNotAsExpected: "errorOfferChanged",
  NotHolder: "errorNotHolder",
  MarketNotApproved: "errorNoPermission",
  ERC721InsufficientApproval: "errorNoPermission",
  PriceBelowMinimum: "errorPriceLow",
};

/** Turns what a wallet or the network answered into a message for the buyer. */
export function messageFor(error: unknown): TextKey {
  if (!(error instanceof BaseError)) return "errorGeneric";
  if (error.walk((e) => e instanceof UserRejectedRequestError)) return "errorRejected";
  if (error.walk((e) => e instanceof InsufficientFundsError)) return "errorNoGas";
  if (error.walk((e) => e instanceof WaitForTransactionReceiptTimeoutError)) return "slowTx";
  const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (reverted instanceof ContractFunctionRevertedError) {
    const name = reverted.data?.errorName;
    if (name && Object.hasOwn(byErrorName, name)) return byErrorName[name];
  }
  // Some wallets only pass a code, at any depth of the error.
  const hasCode = (code: number) => Boolean(error.walk((e) => (e as { code?: unknown } | null)?.code === code));
  if (hasCode(4001)) return "errorRejected";
  if (hasCode(-32002)) return "errorPending";
  return "errorGeneric";
}
