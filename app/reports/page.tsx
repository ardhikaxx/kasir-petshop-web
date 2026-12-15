"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Trophy } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PAYMENT_LABEL, type CapitalExpense, type Transaction } from "@/types";
import type { PeriodSummary } from "@/lib/reports";
import { apiGet } from "@/lib/api/client";
import { formatDateTimeWIB, formatShortDayKey, monthStartKey, todayKey } from "@/utils/date";
import { formatCompact, formatPercent, formatRupiah } from "@/utils/money";
import { grossProfit } from "@/lib/calc";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

interface ReportRes {
  from: string;
  to: string;
  summary: PeriodSummary;
  transactions: Transaction[];
  expenses: CapitalExpense[];
}

function ReportsContent() {
  const [from, setFrom] = useState(monthStartKey());
  const [to, setTo] = useState(todayKey());
  const [chartMode, setChartMode] = useState<"both" | "omzet" | "profit">("both");
  const [data, setData] = useState<ReportRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<ReportRes>(`/api/reports/summary?from=${from}&to=${to}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat laporan");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6DDD6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
          <span className="text-xs text-[#75625C]">s/d</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
          <Button size="sm" variant="outline" onClick={() => { const t = todayKey(); setFrom(t); setTo(t); }}>Hari Ini</Button>
          <Button size="sm" variant="outline" onClick={() => { setFrom(monthStartKey()); setTo(todayKey()); }}>Bulan Ini</Button>
        </div>
        <div className="flex gap-2">
          <Link href="/reports/bestsellers"><Button size="sm" variant="outline"><Trophy className="h-3.5 w-3.5 text-[#C98A63]" /> Best Sellers</Button></Link>
          <a href={`/api/reports/export?from=${from}&to=${to}`}><Button size="sm"><Download className="h-3.5 w-3.5" /> Ekspor CSV</Button></a>
        </div>
      </div>

      {loading ? <LoadingSkeleton rows={6} /> : error || !data ? <ErrorState message={error} onRetry={load} /> : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="text-xs text-[#75625C]">Omzet ({data.summary.transaction_count} trx)</div>
              <div className="mt-1 text-lg font-bold text-[#8C5647]">{formatRupiah(data.summary.omzet)}</div>
            </div>
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="text-xs text-[#75625C]">Total HPP</div>
              <div className="mt-1 text-lg font-bold">{formatRupiah(data.summary.total_cost)}</div>
            </div>
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="text-xs text-[#75625C]">Estimasi Laba Bersih</div>
              <div className={`mt-1 text-lg font-bold ${data.summary.net_profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                {formatRupiah(data.summary.net_profit)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="text-xs text-[#75625C]">Modal Keluar</div>
              <div className="mt-1 text-lg font-bold">{formatRupiah(data.summary.capital_out)}</div>
              <div className="text-[11px] text-[#75625C]">Kulakan {formatRupiah(data.summary.expenses_by_category.kulakan)}</div>
            </div>
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
              <div className="text-xs text-[#75625C]">Diskon &amp; Pajak</div>
              <div className="mt-1 text-sm font-bold">{formatRupiah(data.summary.discount_total)} / {formatRupiah(data.summary.tax_total)}</div>
            </div>
          </div>

          {/* Metode Pembayaran */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4 space-y-3">
            <h2 className="text-sm font-bold">Pembagian Metode Pembayaran</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {data.summary.payments.map((p) => (
                <div key={p.method} className="space-y-1.5 rounded-lg border border-[#E6DDD6] p-3">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold">{PAYMENT_LABEL[p.method]} ({p.count})</span>
                    <span className="text-[#75625C]">{formatPercent(p.percentage)}</span>
                  </div>
                  <div className="text-sm font-bold text-[#8C5647]">{formatRupiah(p.amount)}</div>
                  <div className="h-1.5 w-full rounded-full bg-[#F3EEE9] overflow-hidden">
                    <div className="h-full bg-[#8C5647]" style={{ width: `${Math.min(100, p.percentage)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Grafik Penjualan Harian */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Grafik Penjualan Harian</h2>
                <p className="text-xs text-[#75625C]">
                  Hari aktif: <strong>{data.summary.active_days}</strong> · Rata-rata:{" "}
                  <strong>{formatRupiah(data.summary.avg_daily_omzet)}</strong>
                  {data.summary.peak_day && (
                    <> · Puncak: <strong>{formatShortDayKey(data.summary.peak_day.date)} ({formatRupiah(data.summary.peak_day.omzet)})</strong></>
                  )}
                </p>
              </div>
              <div className="flex gap-1">
                {([["both", "Omzet & Laba"], ["omzet", "Omzet"], ["profit", "Laba Kotor"]] as const).map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setChartMode(k)} className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${chartMode === k ? "bg-[#8C5647] text-white" : "bg-[#FAF8F5] text-[#2D1E1A]"}`}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.summary.daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6DDD6" />
                  <XAxis dataKey="date" tickFormatter={formatShortDayKey} tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatRupiah(Number(v))} labelFormatter={(l) => formatShortDayKey(String(l))} />
                  <Legend />
                  {data.summary.avg_daily_omzet > 0 && <ReferenceLine y={data.summary.avg_daily_omzet} stroke="#C98A63" strokeDasharray="4 4" />}
                  {(chartMode === "both" || chartMode === "omzet") && <Line type="monotone" dataKey="omzet" name="Omzet" stroke="#8C5647" strokeWidth={2} dot={false} />}
                  {(chartMode === "both" || chartMode === "profit") && <Line type="monotone" dataKey="gross_profit" name="Laba Kotor" stroke="#B58476" strokeWidth={2} dot={false} />}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Tabel Transaksi Periode */}
          <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
            <div className="border-b border-[#E6DDD6] px-4 py-3 text-sm font-bold">Rincian Transaksi ({data.transactions.length})</div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] text-[#75625C] sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">No. Transaksi</th>
                    <th className="px-4 py-2.5">Waktu</th>
                    <th className="px-4 py-2.5 text-right">Subtotal</th>
                    <th className="px-4 py-2.5 text-right">Diskon</th>
                    <th className="px-4 py-2.5 text-right">Pajak</th>
                    <th className="px-4 py-2.5 text-right">HPP</th>
                    <th className="px-4 py-2.5 text-right">Grand Total</th>
                    <th className="px-4 py-2.5 text-right">Est. Laba</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EEE9]">
                  {data.transactions.filter((t) => t.status === "completed").map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2 font-mono text-[#8C5647]">{t.transaction_number}</td>
                      <td className="px-4 py-2 text-[#75625C]">{formatDateTimeWIB(t.transaction_date)}</td>
                      <td className="px-4 py-2 text-right">{formatRupiah(t.subtotal)}</td>
                      <td className="px-4 py-2 text-right">{formatRupiah(t.discount_amount)}</td>
                      <td className="px-4 py-2 text-right">{formatRupiah(t.tax_amount)}</td>
                      <td className="px-4 py-2 text-right">{formatRupiah(t.total_cost)}</td>
                      <td className="px-4 py-2 text-right font-bold">{formatRupiah(t.grand_total)}</td>
                      <td className="px-4 py-2 text-right font-semibold text-emerald-700">{formatRupiah(grossProfit(t))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <AppShell title="Laporan Penjualan" subtitle="Analisis omzet, HPP, laba bersih, dan grafik harian">
      <PinGate feature="reports">
        <ReportsContent />
      </PinGate>
    </AppShell>
  );
}
