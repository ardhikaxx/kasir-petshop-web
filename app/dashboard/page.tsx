"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, TrendingUp, Package, AlertTriangle, Wallet, Receipt, ShoppingBag } from "lucide-react";
import { EXPENSE_CATEGORIES, EXPENSE_LABEL, PAYMENT_LABEL, PAYMENT_METHODS, type PaymentMethod, type Product, type Transaction } from "@/types";
import { apiGet, apiPost } from "@/lib/api/client";
import { subscribeRevisions } from "@/lib/firebase";
import { formatRupiah } from "@/utils/money";
import { formatTimeWIB, todayKey } from "@/utils/date";
import { toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import CurrencyInput from "@/components/CurrencyInput";

interface DashboardData {
  date: string;
  omzet: number;
  transaction_count: number;
  total_cost: number;
  cost_products: number;
  cost_services: number;
  gross_profit: number;
  operating_expense: number;
  net_profit: number;
  active_products: number;
  active_services: number;
  capital_out: number;
  kulakan: number;
  operasional: number;
  low_stock_count: number;
  out_stock_count: number;
  payments: { method: PaymentMethod; count: number; amount: number; percentage: number }[];
  stock_alerts: Product[];
  recent_transactions: Transaction[];
  top_week: { name: string; code: string; type: string; quantity: number; revenue: number }[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Input Modal Keluar
  const [expOpen, setExpOpen] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expCat, setExpCat] = useState("operasional");
  const [expAmount, setExpAmount] = useState("");
  const [expMethod, setExpMethod] = useState<PaymentMethod>("cash");
  const [expNotes, setExpNotes] = useState("");
  const [savingExp, setSavingExp] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<DashboardData>("/api/dashboard");
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const unsub = subscribeRevisions(["transactions", "products", "services", "capital_expenses"], load);
    return () => unsub();
  }, [load]);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExp(true);
    try {
      await apiPost("/api/expenses", {
        expense_date: todayKey(),
        category: expCat,
        title: expTitle,
        amount: parseInt(expAmount, 10) || 0,
        payment_method: expMethod,
        notes: expNotes,
      });
      toast.success("Modal keluar berhasil dicatat");
      setExpOpen(false);
      setExpTitle("");
      setExpAmount("");
      setExpNotes("");
      load();
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan pengeluaran");
    } finally {
      setSavingExp(false);
    }
  };

  return (
    <AppShell
      title="Dashboard Operasional"
      subtitle="Ringkasan aktivitas toko hari ini (WIB)"
      actions={
        <Button size="sm" onClick={() => setExpOpen(true)}>
          <Plus className="h-3.5 w-3.5" /> Input Modal Keluar
        </Button>
      }
    >
      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error || !data ? (
        <ErrorState message={error || "Data tidak tersedia"} onRetry={load} />
      ) : (
        <div className="space-y-5">
          {/* 6 Kartu Metrik Utama */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#75625C]">
                <span>Omzet Hari Ini</span>
                <TrendingUp className="h-4 w-4 text-[#8C5647]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#8C5647]">{formatRupiah(data.omzet)}</div>
              <div className="mt-1 text-xs text-[#75625C]">{data.transaction_count} transaksi selesai</div>
            </div>

            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#75625C]">
                <span>Total HPP Terjual</span>
                <ShoppingBag className="h-4 w-4 text-[#B58476]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#2D1E1A]">{formatRupiah(data.total_cost)}</div>
              <div className="mt-1 text-xs text-[#75625C]">
                Produk: {formatRupiah(data.cost_products)} · Jasa: {formatRupiah(data.cost_services)}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#75625C]">
                <span>Estimasi Keuntungan Bersih</span>
                <TrendingUp className="h-4 w-4 text-emerald-700" />
              </div>
              <div className={`mt-2 text-2xl font-bold ${data.net_profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                {formatRupiah(data.net_profit)}
              </div>
              <div className="mt-1 text-xs text-[#75625C]">
                Laba kotor {formatRupiah(data.gross_profit)} − Beban {formatRupiah(data.operating_expense)}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#75625C]">
                <span>Transaksi &amp; Katalog Aktif</span>
                <Package className="h-4 w-4 text-[#B58476]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#2D1E1A]">{data.transaction_count} Transaksi</div>
              <div className="mt-1 text-xs text-[#75625C]">
                {data.active_products} produk aktif · {data.active_services} layanan aktif
              </div>
            </div>

            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#75625C]">
                <span>Total Modal Keluar Hari Ini</span>
                <Wallet className="h-4 w-4 text-[#C98A63]" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#2D1E1A]">{formatRupiah(data.capital_out)}</div>
              <div className="mt-1 text-xs text-[#75625C]">
                Kulakan: {formatRupiah(data.kulakan)} · Operasional: {formatRupiah(data.operasional)}
              </div>
            </div>

            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#75625C]">
                <span>Peringatan Stok</span>
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-[#2D1E1A]">
                {data.low_stock_count + data.out_stock_count} Produk
              </div>
              <div className="mt-1 text-xs text-[#75625C]">
                <span className="text-amber-700 font-medium">{data.low_stock_count} menipis</span> ·{" "}
                <span className="text-red-700 font-medium">{data.out_stock_count} habis</span>
              </div>
            </div>
          </div>

          {/* Ringkasan Metode Pembayaran */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
            <h2 className="text-sm font-bold text-[#2D1E1A] mb-3">Metode Pembayaran Hari Ini</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {data.payments.map((p) => (
                <div key={p.method} className="rounded-lg border border-[#E6DDD6] bg-[#FAF8F5] p-3">
                  <div className="flex items-center justify-between text-xs text-[#75625C]">
                    <span>{PAYMENT_LABEL[p.method]}</span>
                    <span>{p.count} trx</span>
                  </div>
                  <div className="mt-1 text-base font-bold text-[#2D1E1A]">{formatRupiah(p.amount)}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Stok Menipis & Habis */}
            <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E6DDD6] px-4 py-3">
                <h2 className="text-sm font-bold text-[#2D1E1A]">Stok Menipis &amp; Habis</h2>
                <Link href="/inventory" className="text-xs font-medium text-[#8C5647] hover:underline">
                  Lihat Semua
                </Link>
              </div>
              {data.stock_alerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#75625C]">Semua stok produk dalam kondisi aman.</div>
              ) : (
                <div className="divide-y divide-[#F3EEE9]">
                  {data.stock_alerts.map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <div>
                        <div className="font-semibold text-[#2D1E1A]">{p.name}</div>
                        <div className="text-[11px] text-[#75625C]">
                          {p.sku} · Min: {p.min_stock} {p.unit}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={p.stock <= 0 ? "red" : "yellow"}>
                          {p.stock} {p.unit}
                        </Badge>
                        <Link
                          href={`/inventory?product_id=${p.id}`}
                          className="rounded-md border border-[#DDD2C9] px-2 py-1 text-[11px] font-medium text-[#8C5647] hover:bg-[#FAF8F5]"
                        >
                          + Stok
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 5 Terlaris Minggu Ini */}
            <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E6DDD6] px-4 py-3">
                <h2 className="text-sm font-bold text-[#2D1E1A]">5 Terlaris Minggu Ini</h2>
                <Link href="/reports/bestsellers" className="text-xs font-medium text-[#8C5647] hover:underline">
                  Peringkat Lengkap
                </Link>
              </div>
              {data.top_week.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#75625C]">Belum ada penjualan minggu ini.</div>
              ) : (
                <div className="divide-y divide-[#F3EEE9]">
                  {data.top_week.map((it, i) => (
                    <div key={i} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <div>
                        <div className="font-semibold text-[#2D1E1A]">
                          #{i + 1} {it.name}
                        </div>
                        <div className="text-[11px] text-[#75625C]">
                          {it.code} · {it.type === "service" ? "Layanan" : "Produk"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[#8C5647]">{it.quantity} terjual</div>
                        <div className="text-[11px] text-[#75625C]">{formatRupiah(it.revenue)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 5 Transaksi Terbaru */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E6DDD6] px-4 py-3">
              <h2 className="text-sm font-bold text-[#2D1E1A] flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#8C5647]" /> 5 Transaksi Kasir Terbaru
              </h2>
              <Link href="/transactions" className="text-xs font-medium text-[#8C5647] hover:underline">
                Riwayat Lengkap
              </Link>
            </div>
            {data.recent_transactions.length === 0 ? (
              <EmptyState title="Belum ada transaksi" description="Transaksi dari Kasir POS akan muncul di sini." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F5] text-[#75625C]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">No. Transaksi</th>
                      <th className="px-4 py-2.5 font-medium">Waktu</th>
                      <th className="px-4 py-2.5 font-medium">Pelanggan</th>
                      <th className="px-4 py-2.5 font-medium">Metode</th>
                      <th className="px-4 py-2.5 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EEE9]">
                    {data.recent_transactions.map((t) => (
                      <tr key={t.id} className="hover:bg-[#FAF8F5]/60">
                        <td className="px-4 py-2.5 font-mono font-semibold text-[#8C5647]">
                          <Link href={`/transactions/${t.id}`} className="hover:underline">
                            {t.transaction_number}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 text-[#75625C]">{formatTimeWIB(t.transaction_date)} WIB</td>
                        <td className="px-4 py-2.5">{t.customer_name || "-"}</td>
                        <td className="px-4 py-2.5">{PAYMENT_LABEL[t.payment_method]}</td>
                        <td className="px-4 py-2.5 text-right font-bold">{formatRupiah(t.grand_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Input Modal Keluar */}
      <Modal open={expOpen} onClose={() => setExpOpen(false)} title="Input Modal Keluar">
        <form onSubmit={handleSaveExpense} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Judul Pengeluaran</label>
            <input
              required
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Mis. Listrik toko / Beli plastik"
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kategori</label>
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Metode Pembayaran</label>
              <select
                value={expMethod}
                onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nominal (Rp)</label>
            <CurrencyInput
              required
              type="number"
              min={1}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Catatan (Opsional)</label>
            <textarea
              rows={2}
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setExpOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={savingExp}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
