import type { Metadata } from "next";
import { IBM_Plex_Mono, Source_Sans_3, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { AppNav } from "@/components/AppNav";

const display = Source_Serif_4({
  subsets: ["latin", "vietnamese"],
  variable: "--font-display",
  display: "swap",
});

const sans = Source_Sans_3({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MathBits — 1 board sim → TikTok",
  description:
    "MathBits: Algorithm Engine + Simulation → một board animate (f(t)) → TikTok 20–25s music_only — không hook, không TTS, không caption",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="font-sans antialiased">
        <AppNav />
        <main className="ku-container py-6 sm:py-10">{children}</main>
      </body>
    </html>
  );
}
