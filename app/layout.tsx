import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "學生證 Barcode 測試",
  description: "使用相機測試學生證 barcode 掃描結果"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}
