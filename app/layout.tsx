import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Manrope } from "next/font/google";

import { currentPalette } from "@/lib/palette";
import { paletteCss } from "@/lib/theme";
import "./globals.css";

// Gallery look (chosen 14 Dec): a slim fashion serif for headlines and a modern sans for text.
// Colours still change every quarter (lib/theme.ts).
const sans = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Dashboard", statusBarStyle: "default" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const palette = await currentPalette();
  return (
    <html lang="en-GB" className={`${sans.variable} ${display.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: paletteCss(palette) }} />
        <meta name="theme-color" content={palette.ground} />
      </head>
      <body>{children}</body>
    </html>
  );
}
