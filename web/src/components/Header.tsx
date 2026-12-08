"use client";

import Link from "next/link";

import { network } from "@/config/network";
import { track } from "@/lib/analytics";
import { shortAddress } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet";

export function Header() {
  const { language, setLanguage, t } = useLanguage();
  const { address } = useWallet();
  return (
    <>
      {network.testToken && <div className="banner">{t("testnetBanner")}</div>}
      <header className="header">
        <Link href="/" className="logo">
          ALLKA
          <br />
          ARCHIVO
        </Link>
        <nav className="nav">
          <Link href="/reventa" className="navlink">
            {t("resale")}
          </Link>
          <button
            type="button"
            className="lang"
            onClick={() => {
              const next = language === "es" ? "en" : "es";
              setLanguage(next);
              track("language_change", { site_language: next });
            }}
            aria-label={language === "es" ? "Switch to English" : "Cambiar a español"}
          >
            {language === "es" ? <><strong>ES</strong> / EN</> : <>ES / <strong>EN</strong></>}
          </button>
          <Link href="/archivo" className="btn" style={{ fontSize: 12, padding: "10px 12px" }}>
            {address ? <span className="address">{shortAddress(address)}</span> : t("login")}
          </Link>
        </nav>
      </header>
    </>
  );
}
