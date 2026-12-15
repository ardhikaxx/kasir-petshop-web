"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "pwa-install-dismissed-at";
const DISMISS_DAYS = 7;

export default function InstallPrompt() {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;

    const last = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (last && Date.now() - last < DISMISS_DAYS * 86400000) return;

    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/i.test(ua);
    const mobile = ios || /Android|Mobile/i.test(ua) || window.matchMedia("(pointer: coarse) and (max-width: 900px)").matches;
    const raf = requestAnimationFrame(() => {
      setIsIos(ios);
      setIsMobile(mobile);
      // iOS tidak punya prompt otomatis: tampilkan panduan manual.
      if (ios) setVisible(true);
    });

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => setVisible(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setVisible(false);
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === "dismissed") localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setEvent(null);
    setVisible(false);
  };

  if (!visible) return null;

  const title = isMobile ? "Pasang di HP Anda" : "Jadikan aplikasi web";
  const desc = isIos
    ? "Ketuk tombol Bagikan lalu pilih \"Tambah ke Layar Utama\" agar bisa dibuka seperti aplikasi."
    : isMobile
      ? "Install Aurora Kasir di layar utama HP agar lebih cepat dibuka seperti aplikasi."
      : "Pasang Aurora Kasir sebagai aplikasi di laptop/komputer: buka cepat dari desktop, tampil tanpa tab browser.";

  return (
    <div
      role="dialog"
      aria-label={title}
      className={`fixed z-[60] rounded-2xl border border-[#E6DDD6] bg-white p-4 shadow-xl ${
        isMobile ? "inset-x-3 bottom-3" : "bottom-5 right-5 w-80"
      }`}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Tutup"
        className="absolute right-2.5 top-2.5 rounded-md p-1 text-[#75625C] hover:bg-[#F3EEE9] cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl border border-[#E6DDD6]" />
        <div className="min-w-0">
          <div className="text-sm font-bold text-[#2D1E1A]">{title}</div>
          <p className="mt-0.5 text-xs leading-relaxed text-[#75625C]">{desc}</p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={dismiss}
          className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#75625C] hover:bg-[#F3EEE9] cursor-pointer"
        >
          Nanti saja
        </button>
        {isIos ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F3EEE9] px-3 py-1.5 text-xs font-semibold text-[#8C5647]">
            <Share className="h-3.5 w-3.5" /> Bagikan → Layar Utama
          </span>
        ) : (
          <button
            type="button"
            onClick={install}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8C5647] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7A4A3D] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> {isMobile ? "Install" : "Pasang Aplikasi"}
          </button>
        )}
      </div>
    </div>
  );
}
