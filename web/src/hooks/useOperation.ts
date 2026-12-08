"use client";

import { useState } from "react";
import type { Abi, Address, ContractFunctionArgs, ContractFunctionName } from "viem";
import { useConfig, useWriteContract } from "wagmi";
import { simulateContract } from "wagmi/actions";

import { network } from "@/config/network";
import { messageFor } from "@/lib/errors";
import type { TextKey } from "@/lib/i18n";
import { waitForOwn } from "@/lib/operations";
import { useWallet } from "@/lib/wallet";

/** Where an operation is: asking the network if it would work, waiting for the wallet, waiting for the network. */
export type OperationStep = "idle" | "checking" | "wallet" | "confirming" | "slow";

type Writes = "nonpayable" | "payable";

/**
 * One operation signed by the visitor's wallet. Before the wallet opens, the site asks the network whether the
 * operation would go through, so the wallet only opens for something that can work. `run` answers true only when
 * the network confirmed that same operation: a wallet can cancel a pending operation or put another in its place.
 */
export function useOperation() {
  const config = useConfig();
  const { address } = useWallet();
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = useState<OperationStep>("idle");
  const [error, setError] = useState<TextKey | null>(null);
  const [hash, setHash] = useState<`0x${string}` | null>(null);

  async function run<
    const abi extends Abi,
    name extends ContractFunctionName<abi, Writes>,
    args extends ContractFunctionArgs<abi, Writes, name>,
  >(
    request: { address: Address; abi: abi; functionName: name; args: args },
    /** Messages for this operation that differ from the usual one for the same refusal. */
    messages: Partial<Record<TextKey, TextKey>> = {},
  ): Promise<boolean> {
    if (!address) return false;
    setError(null);
    setHash(null);
    setStep("checking");
    try {
      // The types of the request were checked where `run` was called; from here on it is passed along as it came.
      await simulateContract(config, { ...request, account: address, chainId: network.chain.id } as never);
      setStep("wallet");
      const sent = await writeContractAsync({ ...request, chainId: network.chain.id } as never);
      setHash(sent);
      setStep("confirming");
      const own = await waitForOwn(config, sent);
      setStep("idle");
      if (!own) setError("errorReplaced");
      return own;
    } catch (e) {
      const message = messageFor(e);
      if (message === "slowTx") {
        setStep("slow");
      } else {
        setError(messages[message] ?? message);
        setStep("idle");
      }
      return false;
    }
  }

  return {
    step,
    error,
    hash,
    run,
    /** True from the tap until the network answers: nothing else should be sent meanwhile. */
    busy: step === "checking" || step === "wallet" || step === "confirming",
    reset: () => {
      setStep("idle");
      setError(null);
      setHash(null);
    },
  };
}
