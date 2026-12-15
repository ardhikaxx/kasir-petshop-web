"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { BestSellerRow } from "@/lib/reports";
import { apiGet } from "@/lib/api/client";
import { monthStartKey, todayKey, weekStartKey } from "@/utils/date";
import { formatRupiah } from "@/utils/money";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

function BestSellersContent() {
  const [from, setFrom] = useState(monthStartKey());
  const [to, setTo] = useState(todayKey());
  const [data, setData] = useState<{ products: BestSellerRow[]; services: BestSellerRow[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<{ products: BestSellerRow[]; services: BestSellerRow[] }>(`/api/reports/bestsellers?from=${from}&to=${to}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat best sellers");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const renderTable = (title: string, rows: BestSellerRow[]) => (
    <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
      <div className="border-b border-[#E6DDD6] px-4 py-3 text-sm font-bold">{title}</div>
      {rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#75625C]">Belum ada penjualan pada periode ini.</div>
      ) : (
        <table className="w-full text-left text-xs">
          <thead className="bg-[#FAF8F5] text-[#75625C]">
            <tr>
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">Nama</th>
              <th className="px-3 py-2.5 text-center">Qty</th>
              <th className="px-3 py-2.5 text-right">Omzet</th>
              <th className="px-3 py-2.5 text-right">Laba Kotor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3EEE9]">
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td className="px-3 py-2.5 font-bold text-[#8C5647]">{i + 1}</td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold">{r.name}</div>
                  <div className="font-mono text-[11px] text-[#75625C]">{r.code}</div>
                </td>
                <td className="px-3 py-2.5 text-center font-bold">{r.quantity}</td>
                <td className="px-3 py-2.5 text-right">{formatRupiah(r.revenue)}</td>
                <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">{formatRupiah(r.gross_profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6DDD6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
          <Button size="sm" variant="outline" onClick={() => { const t = todayKey(); setFrom(t); setTo(t); }}>Hari Ini</Button>
          <Button size="sm" variant="outline" onClick={() => { setFrom(weekStartKey()); setTo(todayKey()); }}>Minggu Ini</Button>
          <Button size="sm" variant="outline" onClick={() => { setFrom(monthStartKey()); setTo(todayKey()); }}>Bulan Ini</Button>
        </div>
        <Link href="/reports"><Button size="sm" variant="outline"><ArrowLeft className="h-3.5 w-3.5" /> Kembali</Button></Link>
      </div>

      {loading ? <LoadingSkeleton rows={6} /> : error || !data ? <ErrorState message={error} onRetry={load} /> : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {renderTable("Top 20 Produk Fisik Terlaris", data.products)}
          {renderTable("Top 20 Layanan Jasa Terlaris", data.services)}
        </div>
      )}
    </div>
  );
}

export default function BestSellersPage() {
  return (
    <AppShell title="Produk &amp; Layanan Terlaris" subtitle="Peringkat 20 terlaris berdasarkan kuantitas terjual">
      <PinGate feature="reports">
        <BestSellersContent />
      </PinGate>
    </AppShell>
  );
}
