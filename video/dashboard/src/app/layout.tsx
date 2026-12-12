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
  title: "MathBits — Valid 9:16 CREATE",
  description:
    "MathBits M8.11: one-button Valid 9:16 CREATE (myth · quiz · surprising number) with CREATE Voice + Music, Valid CREATE artifacts, and CREATE M8.8 quality gate.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body className="font-sans antialiased min-h-screen flex flex-col selection:bg-cyan-400/20 selection:text-cyan-100">
        <AppNav />
        <main className="ku-container flex-1 py-6 sm:py-10">{children}</main>
      </body>
    </html>
  );
}
