"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArchiveRestore,
  BarChart3,
  Boxes,
  History,
  KeyRound,
  LayoutDashboard,
  Lock,
  LockOpen,
  Menu,
  Package,
  PawPrint,
  Settings,
  ShoppingCart,
  Scissors,
  Tags,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import Swal from "sweetalert2";
import type { FeatureKey } from "@/types";
import { formatLongDateWIB } from "@/utils/date";
import { subscribeConnection } from "@/lib/firebase";
import { apiGet, apiPost } from "@/lib/api/client";
import { toast } from "@/lib/toast";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  feature?: FeatureKey;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Kasir POS", href: "/pos", icon: ShoppingCart },
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Riwayat Transaksi", href: "/transactions", icon: History },
  { label: "Manajemen Produk", href: "/products", icon: Package, feature: "products" },
  { label: "Kategori", href: "/categories", icon: Tags, feature: "categories" },
  { label: "Stok & Mutasi", href: "/inventory", icon: Boxes, feature: "inventory" },
  { label: "Layanan Jasa", href: "/services", icon: Scissors, feature: "services" },
  { label: "Modal & Pengeluaran", href: "/expenses", icon: Wallet, feature: "expenses" },
  { label: "Laporan Penjualan", href: "/reports", icon: BarChart3, feature: "reports" },
  { label: "Pengaturan", href: "/settings", icon: Settings, feature: "settings" },
  { label: "Backup & Restore", href: "/backup", icon: ArchiveRestore, feature: "backup" },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [connected, setConnected] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [unlockedFeature, setUnlockedFeature] = useState<FeatureKey | null>(null);

  const refreshPinStatus = useCallback(() => {
    apiGet<{ unlocked_feature: FeatureKey | null }>("/api/pin/status")
      .then((r) => setUnlockedFeature(r.unlocked_feature))
      .catch(() => setUnlockedFeature(null));
  }, []);

  useEffect(() => {
    refreshPinStatus();
    const unsub = subscribeConnection((ok) => setConnected(ok));
    const onPinChanged = () => refreshPinStatus();
    window.addEventListener("aurora:pin-changed", onPinChanged);
    return () => {
      unsub();
      window.removeEventListener("aurora:pin-changed", onPinChanged);
    };
  }, [pathname, refreshPinStatus]);

  useEffect(() => {
    setSyncing(true);
    const t = setTimeout(() => setSyncing(false), 350);
    return () => clearTimeout(t);
  }, [pathname]);

  const handleResetPin = async () => {
    const res = await Swal.fire({
      title: "Reset PIN ke Default?",
      html: '<p class="text-sm text-[#75625C]">PIN akan dikembalikan ke <strong>PIN default sistem</strong> dan seluruh menu terproteksi akan dikunci kembali.</p><p class="mt-2 text-xs text-[#75625C]">Ketik <strong>RESET</strong> untuk konfirmasi:</p>',
      input: "text",
      inputPlaceholder: "Ketik RESET",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Reset PIN",
      cancelButtonText: "Batal",
      confirmButtonColor: "#B91C1C",
      cancelButtonColor: "#B58476",
      preConfirm: (val) => {
        if (val !== "RESET") {
          Swal.showValidationMessage('Ketik "RESET" dengan huruf kapital');
          return false;
        }
        return val;
      },
    });
    if (!res.isConfirmed) return;
    try {
      await apiPost("/api/pin/reset", { confirm: "RESET" });
      toast.success("PIN berhasil direset ke default dan semua menu dikunci");
      window.dispatchEvent(new Event("aurora:pin-changed"));
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message || "Gagal mereset PIN");
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-[#E6DDD6] px-4 py-4">
        <Link href="/pos" className="flex items-center gap-2.5" onClick={() => setDrawerOpen(false)}>
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[#E6DDD6] bg-[#FAF8F5]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Aurora Vetcare" className="h-full w-full object-cover" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-[#2D1E1A]">AURORA VETCARE</div>
            <div className="text-[11px] text-[#B58476] font-medium">Pet Shop &amp; Care POS</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1.5 text-[#75625C] hover:bg-[#FAF8F5] lg:hidden"
          aria-label="Tutup menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          const isLocked = item.feature && unlockedFeature !== item.feature;
          const isOpen = item.feature && unlockedFeature === item.feature;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                active ? "bg-[#8C5647] text-white" : "text-[#2D1E1A] hover:bg-[#FAF8F5]"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${active ? "text-white" : "text-[#B58476]"}`} />
                {item.label}
              </span>
              {isLocked && <Lock className={`h-3.5 w-3.5 ${active ? "text-white/80" : "text-[#75625C]"}`} />}
              {isOpen && <LockOpen className={`h-3.5 w-3.5 ${active ? "text-[#C98A63]" : "text-[#8C5647]"}`} />}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#E6DDD6] p-3">
        <button
          type="button"
          onClick={handleResetPin}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#DDD2C9] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#2D1E1A] hover:bg-[#EFE8E2] transition-colors cursor-pointer"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#C98A63]" />
          Reset PIN
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row gap-3 lg:gap-5 p-2.5 sm:p-4 lg:p-5 bg-[#FAF8F5]">
      {/* Floating Sidebar Desktop */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 sticky top-5 h-[calc(100vh-2.5rem)] rounded-2xl border border-[#E6DDD6] bg-white shadow-sm overflow-hidden">
        {sidebarContent}
      </aside>

      {/* Floating Drawer Mobile / Tablet */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex p-2.5 sm:p-4 lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] h-full rounded-2xl border border-[#E6DDD6] bg-white shadow-xl overflow-hidden">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col gap-3 lg:gap-4">
        {/* Floating Topbar (Mobile-First) */}
        <header className="sticky top-2.5 sm:top-4 lg:top-5 z-30 rounded-2xl border border-[#E6DDD6] bg-white/95 backdrop-blur-xs px-3.5 py-2.5 sm:px-5 sm:py-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="rounded-xl border border-[#DDD2C9] p-2 text-[#2D1E1A] hover:bg-[#FAF8F5] lg:hidden shrink-0"
                aria-label="Buka menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm sm:text-base font-bold text-[#2D1E1A] leading-tight">{title}</h1>
                {subtitle && <p className="truncate text-[11px] sm:text-xs text-[#75625C]">{subtitle}</p>}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 text-xs">
              {actions}
              <span className="hidden md:inline-flex items-center rounded-xl border border-[#E6DDD6] bg-[#FAF8F5] px-2.5 py-1.5 text-[#75625C]">
                {formatLongDateWIB()}
              </span>
              {!connected && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2 sm:px-2.5 py-1.5 font-medium text-red-700">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Offline</span>
                </span>
              )}
              {connected && syncing && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6DDD6] bg-[#FAF8F5] px-2 sm:px-2.5 py-1.5 font-medium text-[#75625C]">
                  <Wifi className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Menyinkronkan...</span>
                </span>
              )}
              <span className="hidden sm:inline-flex items-center rounded-xl bg-[#8C5647]/10 px-2.5 py-1.5 font-medium text-[#8C5647]">
                Kasir Aurora
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
