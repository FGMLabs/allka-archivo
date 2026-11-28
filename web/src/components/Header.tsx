"use client";

import Link from "next/link";
import { useConnection } from "wagmi";

import { network } from "@/config/network";
import { shortAddress } from "@/lib/format";
import { useLanguage } from "@/lib/i18n";

export function Header() {
  const { language, setLanguage, t } = useLanguage();
  const { address } = useConnection();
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
          <button
            type="button"
            className="lang"
            onClick={() => setLanguage(language === "es" ? "en" : "es")}
            aria-label={language === "es" ? "Switch to English" : "Cambiar a español"}
          >
            {language === "es" ? <><strong>ES</strong> / EN</> : <>ES / <strong>EN</strong></>}
          </button>
          <Link href="/archivo" className="btn" style={{ fontSize: 12, padding: "10px 12px" }}>
            {address ? shortAddress(address) : t("login")}
          </Link>
        </nav>
      </header>
    </>
  );
}
