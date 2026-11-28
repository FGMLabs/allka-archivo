"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useConnect, useConnection, useSwitchChain } from "wagmi";

import { network } from "@/config/network";
import { messageFor } from "@/lib/errors";
import { useLanguage, type TextKey } from "@/lib/i18n";

/**
 * Shows its children only once a wallet is connected on the right network. Until then it shows the button that
 * gets there: connect, or switch network.
 */
export function WalletGate({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const { address, chainId, status } = useConnection();
  const { connectors, connectAsync, isPending: connecting } = useConnect();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const [hasWallet, setHasWallet] = useState<boolean | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    setHasWallet(typeof window !== "undefined" && "ethereum" in window);
  }, []);

  if (status === "reconnecting" || status === "connecting" || hasWallet === null) {
    return <p className="small muted">{t("loading")}</p>;
  }

  if (!address) {
    if (!hasWallet) return <p className="notice">{t("noWallet")}</p>;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <button
          type="button"
          className="btn btn-block"
          disabled={connecting}
          onClick={async () => {
            setError(null);
            try {
              await connectAsync({ connector: connectors[0], chainId: network.chain.id });
            } catch (e) {
              setError(messageFor(e));
            }
          }}
        >
          {t("connectWallet")}
        </button>
        {error && <p className="small soft" role="alert">{t(error)}</p>}
      </div>
    );
  }

  if (chainId !== network.chain.id) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <button
          type="button"
          className="btn btn-block"
          disabled={switching}
          onClick={async () => {
            setError(null);
            try {
              await switchChainAsync({ chainId: network.chain.id });
            } catch (e) {
              setError(messageFor(e));
            }
          }}
        >
          {t("switchNetwork")}
        </button>
        {error && <p className="small soft" role="alert">{t(error)}</p>}
      </div>
    );
  }

  return <>{children}</>;
}
