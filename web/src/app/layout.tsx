import type { Metadata, Viewport } from "next";

import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";

import { Analytics } from "@/components/Analytics";
import { AnalyticsNotice } from "@/components/AnalyticsNotice";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Providers } from "@/components/Providers";
import { analyticsEnabledOnServer } from "@/config/analytics";

export const metadata: Metadata = {
  title: "Allka Archivo",
  description: "Piezas únicas de allka, con su certificado digital en la red Conflux.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Only the public site measures visits; previews, local runs and tests get none of it.
  const measured = analyticsEnabledOnServer();
  return (
    <html lang="es">
      <body>
        <Providers>
          <div className="page">
            <Header />
            <main tabIndex={-1}>{children}</main>
            <Footer measured={measured} />
            {measured && <AnalyticsNotice />}
          </div>
        </Providers>
        {measured && <Analytics />}
      </body>
    </html>
  );
}
