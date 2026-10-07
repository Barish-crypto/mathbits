import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sổ tay Shipper",
  description: "Lưu shop và điểm giao nhận, tìm nhanh mỗi chuyến.",
  manifest: "/manifest.webmanifest",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased">{children}</body>
    </html>
  );
}
