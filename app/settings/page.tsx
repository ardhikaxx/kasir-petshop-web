"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Printer, RefreshCw, Save, Trash2, Upload } from "lucide-react";
import Swal from "sweetalert2";
import type { PaperSize, PrinterMode, StoreSettings } from "@/types";
import { apiGet, apiPost, apiPut } from "@/lib/api/client";
import { listWindowsPrinters } from "@/lib/print/windows-raw";
import { printReceiptArea } from "@/lib/print/browser-print";
import { toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";
import CurrencyInput from "@/components/CurrencyInput";

function SettingsContent() {
  const [s, setS] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [winPrinters, setWinPrinters] = useState<string[]>([]);

  // Ganti PIN
  const [curPin, setCurPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confPin, setConfPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    apiGet<{ settings: StoreSettings }>("/api/settings")
      .then((r) => setS(r.settings))
      .catch((e) => setError((e as Error).message || "Gagal memuat pengaturan"))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!s) return;
    setSaving(true);
    try {
      const res = await apiPut<{ settings: StoreSettings }>("/api/settings", s);
      setS(res.settings);
      toast.success("Pengaturan berhasil disimpan");
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan pengaturan");
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await apiPost<{ url: string }>("/api/settings/logo", fd);
      setS((prev) => (prev ? { ...prev, store_logo_url: res.url } : prev));
      toast.success("Logo toko berhasil diunggah");
    } catch (err) {
      toast.error((err as Error).message || "Gagal mengunggah logo");
    } finally {
      setUploading(false);
    }
  };

  const refreshWinPrinters = async () => {
    try {
      const list = await listWindowsPrinters();
      setWinPrinters(list);
      toast.success(`Ditemukan ${list.length} printer Windows`);
    } catch {
      toast.error("Windows RAW Helper tidak berjalan di 127.0.0.1:9199");
    }
  };

  const handleTestPrinter = async () => {
    if (!s) return;
    setTesting(true);
    try {
      if (s.printer_mode === "network") {
        const res = await apiPost<{ message: string }>("/api/settings/test-printer", {
          printer_ip: s.printer_ip,
          printer_port: s.printer_port,
          paper_size: s.paper_size,
          auto_cut: s.auto_cut,
          cash_drawer: s.cash_drawer,
        });
        toast.success(res.message);
      } else {
        printReceiptArea();
      }
    } catch (err) {
      toast.error((err as Error).message || "Tes printer gagal");
    } finally {
      setTesting(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPin(true);
    try {
      await apiPost("/api/settings/pin", { current_pin: curPin, new_pin: newPin, confirm_pin: confPin });
      toast.success("PIN berhasil diperbarui");
      setCurPin("");
      setNewPin("");
      setConfPin("");
    } catch (err) {
      toast.error((err as Error).message || "Gagal mengganti PIN");
    } finally {
      setSavingPin(false);
    }
  };

  const handleResetTransactions = async () => {
    const res = await Swal.fire({
      title: "Reset Riwayat Transaksi?",
      html: '<p class="text-sm text-[#75625C]">Seluruh transaksi, item transaksi, dan mutasi penjualan akan <strong>dihapus permanen</strong>. Produk, kategori, layanan, modal, dan pengaturan tetap aman.</p><p class="mt-2 text-xs">Ketik <strong>HAPUS RIWAYAT</strong> untuk melanjutkan:</p>',
      input: "text",
      inputPlaceholder: "HAPUS RIWAYAT",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Hapus Riwayat",
      cancelButtonText: "Batal",
      confirmButtonColor: "#B91C1C",
      preConfirm: (v) => (v === "HAPUS RIWAYAT" ? v : (Swal.showValidationMessage('Ketik "HAPUS RIWAYAT"'), false)),
    });
    if (!res.isConfirmed) return;
    try {
      await apiPost("/api/settings/reset-transactions", { confirm: "HAPUS RIWAYAT" });
      toast.success("Riwayat transaksi berhasil direset");
    } catch (err) {
      toast.error((err as Error).message || "Gagal mereset riwayat");
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error || !s) return <ErrorState message={error} />;

  return (
    <div className="space-y-6 max-w-4xl">
      <form onSubmit={handleSave} className="space-y-6">
        {/* Identitas Toko */}
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#2D1E1A]">Identitas Toko</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium mb-1">Nama Toko</label>
              <input required type="text" value={s.store_name} onChange={(e) => setS({ ...s, store_name: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">No. Telepon / WhatsApp</label>
              <input type="text" value={s.store_phone} onChange={(e) => setS({ ...s, store_phone: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input type="email" value={s.store_email} onChange={(e) => setS({ ...s, store_email: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Alamat Toko</label>
            <input type="text" value={s.store_address} onChange={(e) => setS({ ...s, store_address: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
          </div>
        </div>

        {/* Konfigurasi Struk & Printer */}
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#2D1E1A]">Struk &amp; Printer Thermal</h2>
            <Button type="button" size="sm" variant="outline" loading={testing} onClick={handleTestPrinter}>
              <Printer className="h-3.5 w-3.5" /> Tes Cetak Printer
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium mb-1">Ukuran Kertas</label>
              <select value={s.paper_size} onChange={(e) => setS({ ...s, paper_size: e.target.value as PaperSize })} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
                <option value="58mm">58mm (32 karakter)</option>
                <option value="80mm">80mm (48 karakter)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mode Pencetakan</label>
              <select value={s.printer_mode} onChange={(e) => setS({ ...s, printer_mode: e.target.value as PrinterMode })} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
                <option value="browser">Browser Print (window.print)</option>
                <option value="windows_raw">Windows RAW Printing (Helper Lokal)</option>
                <option value="network">Network Printing (ESC/POS TCP 9100)</option>
              </select>
            </div>
          </div>

          {s.printer_mode === "windows_raw" && (
            <div className="flex gap-2">
              <select value={s.printer_name} onChange={(e) => setS({ ...s, printer_name: e.target.value })} className="h-10 flex-1 rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
                <option value="">-- Pilih Printer Windows --</option>
                {s.printer_name && !winPrinters.includes(s.printer_name) && <option value={s.printer_name}>{s.printer_name}</option>}
                {winPrinters.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <Button type="button" variant="outline" onClick={refreshWinPrinters}><RefreshCw className="h-4 w-4" /></Button>
            </div>
          )}

          {s.printer_mode === "network" && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">IP Printer LAN/WiFi</label>
                <input type="text" value={s.printer_ip} onChange={(e) => setS({ ...s, printer_ip: e.target.value })} placeholder="192.168.1.100" className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Port (Default 9100)</label>
                <input type="text" value={s.printer_port} onChange={(e) => setS({ ...s, printer_port: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={s.auto_cut} onChange={(e) => setS({ ...s, auto_cut: e.target.checked })} className="h-4 w-4 accent-[#8C5647]" />
              ESC/POS Auto Cut (GS V B 0)
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={s.cash_drawer} onChange={(e) => setS({ ...s, cash_drawer: e.target.checked })} className="h-4 w-4 accent-[#8C5647]" />
              Buka Cash Drawer Otomatis (ESC p)
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Footer Struk (Multiline)</label>
            <textarea rows={2} value={s.receipt_footer} onChange={(e) => setS({ ...s, receipt_footer: e.target.value })} className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm" />
          </div>
        </div>

        {/* Pajak & Parameter */}
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#2D1E1A]">Pajak &amp; Parameter Toko</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={s.tax_enabled} onChange={(e) => setS({ ...s, tax_enabled: e.target.checked })} className="h-4 w-4 accent-[#8C5647]" />
              Aktifkan Pajak
            </label>
            <div>
              <label className="block text-xs font-medium mb-1">Pajak (%)</label>
              <input type="number" min={0} max={100} value={s.tax_percentage} onChange={(e) => setS({ ...s, tax_percentage: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Min. Stok Default</label>
              <input type="number" min={0} value={s.default_min_stock} onChange={(e) => setS({ ...s, default_min_stock: Math.max(0, parseInt(e.target.value, 10) || 0) })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Modal Awal Usaha (Rp)</label>
              <CurrencyInput type="number" min={0} value={s.initial_capital} onChange={(e) => setS({ ...s, initial_capital: Math.max(0, parseInt(e.target.value, 10) || 0) })} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={saving}><Save className="h-4 w-4" /> Simpan Pengaturan</Button>
          </div>
        </div>
      </form>

      {/* Ganti PIN */}
      <form onSubmit={handleChangePin} className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
        <h2 className="text-sm font-bold text-[#2D1E1A] flex items-center gap-2"><KeyRound className="h-4 w-4 text-[#8C5647]" /> Ganti PIN Keamanan</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input required type="password" inputMode="numeric" maxLength={4} value={curPin} onChange={(e) => setCurPin(e.target.value.replace(/\D/g, ""))} placeholder="PIN Saat Ini (4 digit)" className="h-10 rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
          <input required type="password" inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))} placeholder="PIN Baru (4 digit)" className="h-10 rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
          <input required type="password" inputMode="numeric" maxLength={4} value={confPin} onChange={(e) => setConfPin(e.target.value.replace(/\D/g, ""))} placeholder="Konfirmasi PIN Baru" className="h-10 rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" loading={savingPin}>Perbarui PIN</Button>
        </div>
      </form>

      {/* Zona Berbahaya: Reset Riwayat Transaksi */}
      <div className="rounded-xl border border-red-200 bg-red-50/40 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-red-900">Reset Riwayat Transaksi</h2>
          <p className="text-xs text-red-800/80">Menghapus seluruh transaksi, item transaksi, dan mutasi penjualan. Data master tetap aman.</p>
        </div>
        <Button type="button" variant="danger" onClick={handleResetTransactions}>
          <Trash2 className="h-4 w-4" /> Reset Riwayat Transaksi
        </Button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell title="Pengaturan Toko" subtitle="Identitas toko, printer thermal, pajak, PIN, dan pemeliharaan">
      <PinGate feature="settings">
        <SettingsContent />
      </PinGate>
    </AppShell>
  );
}
