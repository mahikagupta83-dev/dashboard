import type { Metadata, Viewport } from "next";
import { Bodoni_Moda, DM_Serif_Display, EB_Garamond, Gloock, Playfair_Display } from "next/font/google";

import { currentPalette } from "@/lib/palette";
import { paletteCss } from "@/lib/theme";
import "./globals.css";

// Body text is a classic book face; the headline font changes every quarter (palette.font).
const sans = EB_Garamond({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const q1 = Gloock({ weight: "400", subsets: ["latin"], variable: "--font-q1", display: "swap", preload: false });
const q2 = Playfair_Display({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-q2", display: "swap", preload: false });
const q3 = DM_Serif_Display({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-q3", display: "swap", preload: false });
const q4 = Bodoni_Moda({ style: ["normal", "italic"], subsets: ["latin"], variable: "--font-q4", display: "swap", preload: false });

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
    <html lang="en-GB" className={`${sans.variable} ${q1.variable} ${q2.variable} ${q3.variable} ${q4.variable}`}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: paletteCss(palette) }} />
        <meta name="theme-color" content={palette.ground} />
      </head>
      <body>{children}</body>
    </html>
  );
}
