import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Literata } from "next/font/google";

import { currentPalette } from "@/lib/palette";
import { paletteCss } from "@/lib/theme";
import "./globals.css";

// Riso look (chosen 17 Dec): a heavy grotesque for headlines and figures (Bricolage Grotesque 800, standing in for
// Hallmark's Cabinet Grotesk, which isn't on Google Fonts) over a bookish serif for text (Literata).
// The two inks change every quarter (lib/theme.ts).
const sans = Literata({ subsets: ["latin"], variable: "--font-sans", display: "swap", axes: ["opsz"] });
const display = Bricolage_Grotesque({ weight: ["800"], subsets: ["latin"], variable: "--font-display", display: "swap" });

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
