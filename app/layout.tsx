import type { Metadata, Viewport } from "next";
import { Abril_Fatface, Bagel_Fat_One, Bricolage_Grotesque, DM_Serif_Display, Shrikhand } from "next/font/google";

import { currentPalette } from "@/lib/palette";
import { paletteCss } from "@/lib/theme";
import "./globals.css";

// Body text has a bit of character; the headline font changes every quarter (palette.font).
const sans = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const q1 = Abril_Fatface({ weight: "400", subsets: ["latin"], variable: "--font-q1", display: "swap", preload: false });
const q2 = Shrikhand({ weight: "400", subsets: ["latin"], variable: "--font-q2", display: "swap", preload: false });
const q3 = Bagel_Fat_One({ weight: "400", subsets: ["latin"], variable: "--font-q3", display: "swap", preload: false });
const q4 = DM_Serif_Display({ weight: "400", subsets: ["latin"], variable: "--font-q4", display: "swap", preload: false });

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
