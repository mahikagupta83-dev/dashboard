import type { Metadata, Viewport } from "next";
import { Fraunces, Instrument_Sans, Space_Mono } from "next/font/google";

import { currentPalette } from "@/lib/palette";
import { paletteCss } from "@/lib/theme";
import "./globals.css";

// "Editorial rebel" (chosen 14 Dec): a heavy, wonky italic headline (Fraunces), a clean modern body
// (Instrument Sans) and typewriter labels and buttons (Space Mono). Colours still change every quarter.
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Fraunces({ style: ["normal", "italic"], weight: "variable", axes: ["SOFT", "WONK", "opsz"], subsets: ["latin"], variable: "--font-display", display: "swap" });
const mono = Space_Mono({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-mono", display: "swap" });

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
    <html lang="en-GB" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: paletteCss(palette) }} />
        <meta name="theme-color" content={palette.ground} />
      </head>
      <body>{children}</body>
    </html>
  );
}
