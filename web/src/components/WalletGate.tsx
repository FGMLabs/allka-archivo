"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useConnect, useSwitchChain } from "wagmi";

import { network } from "@/config/network";
import { track } from "@/lib/analytics";
import { messageFor } from "@/lib/errors";
import { useLanguage, type TextKey } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet";

/** Some in-app browsers put their wallet on the page a moment after it loads. */
const LATE_WALLET_MS = 1500;

function walletInPage(): boolean {
  return typeof window !== "undefined" && "ethereum" in window;
}

/**
 * Shows its children only once a wallet is connected on the right network. Until then it shows the button that
 * gets there: connect, then switch network. They are two separate steps, so refusing the network switch does not
 * undo the connection.
 */
export function WalletGate({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const { address, chainId, status } = useWallet();
  const { connectors, connectAsync, isPending: connecting } = useConnect();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const [hasWallet, setHasWallet] = useState<boolean | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    const check = () => setHasWallet(walletInPage());
    check();
    const timer = setTimeout(check, LATE_WALLET_MS);
    window.addEventListener("ethereum#initialized", check, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("ethereum#initialized", check);
    };
  }, []);

  // Only the silent reconnection when the page opens shows "loading"; a connection the user started shows the button.
  if (status === "reconnecting" || hasWallet === null) {
    return <p className="small muted">{t("loading")}</p>;
  }

  if (!address) {
    if (!hasWallet) return <p className="notice">{t("noWallet")}</p>;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {/* Stays enabled while waiting: if the wallet's window was closed without an answer, tapping again retries. */}
        <button
          type="button"
          className="btn btn-block"
          onClick={async () => {
            setError(null);
            track("wallet_connect_click", {});
            try {
              await connectAsync({ connector: connectors[0] });
              // That a wallet was connected, never which.
              track("wallet_connected", {});
            } catch (e) {
              setError(messageFor(e));
            }
          }}
        >
          {connecting ? t("waitingWallet") : t("connectWallet")}
        </button>
        {error && (
          <p className="small soft" role="alert">
            {t(error)}
          </p>
        )}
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
              track("network_switched", {});
            } catch (e) {
              setError(messageFor(e));
            }
          }}
        >
          {switching ? t("waitingWallet") : t("switchNetwork")}
        </button>
        {error && (
          <p className="small soft" role="alert">
            {t(error)}
          </p>
        )}
      </div>
    );
  }

  return <>{children}</>;
}
