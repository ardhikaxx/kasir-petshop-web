import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import InstallPrompt from "@/components/InstallPrompt";
import NumberInputHelper from "@/components/NumberInputHelper";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = { themeColor: "#8C5647" };

export const metadata: Metadata = {
  title: "AURORA VETCARE — Sistem Kasir & Manajemen Pet Shop",
  description: "Sistem Point of Sale, Inventaris, Layanan Jasa, dan Pembukuan Pet Shop Aurora Vetcare",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#FAF8F5] text-[#2D1E1A]"><NumberInputHelper /><InstallPrompt />{children}</body>
    </html>
  );
}
