"use client";

import { useState } from "react";
import { useConfig, useWriteContract } from "wagmi";
import { simulateContract } from "wagmi/actions";

import { testUsdt0Abi } from "@/abi/testUsdt0";
import { network } from "@/config/network";
import { track } from "@/lib/analytics";
import { messageFor } from "@/lib/errors";
import { useLanguage, type TextKey } from "@/lib/i18n";
import { waitForOwn } from "@/lib/operations";
import { useWallet } from "@/lib/wallet";

const FIFTY = 50_000_000n;

/** On test networks only: mints 50 test USDT0 to the connected wallet. */
export function TestTokenButton({ onDone, disabled = false }: { onDone?: () => void; disabled?: boolean }) {
  const { t } = useLanguage();
  const config = useConfig();
  const { address } = useWallet();
  const { writeContractAsync } = useWriteContract();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  if (!network.testToken) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button
        type="button"
        className="btn btn-ghost btn-block"
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await simulateContract(config, {
              address: network.contracts.paymentToken,
              abi: testUsdt0Abi,
              functionName: "mint",
              args: [FIFTY],
              account: address,
              chainId: network.chain.id,
            });
            const hash = await writeContractAsync({
              address: network.contracts.paymentToken,
              abi: testUsdt0Abi,
              functionName: "mint",
              args: [FIFTY],
              chainId: network.chain.id,
            });
            const own = await waitForOwn(config, hash);
            if (own) track("test_tokens_claimed", {});
            else setError("errorReplaced");
            onDone?.();
          } catch (e) {
            setError(messageFor(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? t("waiting") : t("getTestTokens")}
      </button>
      {error && <p className="small soft" role="alert">{t(error)}</p>}
    </div>
  );
}
