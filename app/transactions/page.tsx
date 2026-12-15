"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { PAYMENT_LABEL, PAYMENT_METHODS, type Paginated, type Transaction } from "@/types";
import { apiGet } from "@/lib/api/client";
import { subscribeRevisions } from "@/lib/firebase";
import { formatDateTimeWIB } from "@/utils/date";
import { formatRupiah } from "@/utils/money";
import { grossProfit } from "@/lib/calc";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";

export default function TransactionsPage() {
  const [data, setData] = useState<Paginated<Transaction> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    try {
      const sp = new URLSearchParams({ page: String(page) });
      if (q) sp.set("q", q);
      if (method) sp.set("payment_method", method);
      if (status) sp.set("status", status);
      if (from) sp.set("from", from);
      if (to) sp.set("to", to);
      const res = await apiGet<Paginated<Transaction>>(`/api/transactions?${sp.toString()}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat riwayat transaksi");
    } finally {
      setLoading(false);
    }
  }, [page, q, method, status, from, to]);

  useEffect(() => {
    load();
    const unsub = subscribeRevisions(["transactions"], load);
    return () => unsub();
  }, [load]);

  return (
    <AppShell title="Riwayat Transaksi" subtitle="Daftar seluruh transaksi kasir &amp; pembatalan (void)">
      <div className="space-y-4">
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75625C]" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari no. transaksi, pelanggan, hewan..."
                className="h-9 w-full rounded-lg border border-[#DDD2C9] pl-9 pr-3 text-xs"
              />
            </div>
            <select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
            >
              <option value="">Semua Metode</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_LABEL[m]}
                </option>
              ))}
            </select>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
            >
              <option value="">Semua Status</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Dibatalkan</option>
            </select>
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
                className="h-9 flex-1 rounded-lg border border-[#DDD2C9] px-2.5 text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setQ("");
                  setMethod("");
                  setStatus("");
                  setFrom("");
                  setTo("");
                  setPage(1);
                }}
              >
                Reset
              </Button>
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : error || !data ? (
          <ErrorState message={error} onRetry={load} />
        ) : data.items.length === 0 ? (
          <EmptyState title="Tidak ada transaksi" description="Belum ada transaksi yang sesuai dengan filter." />
        ) : (
          <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] text-[#75625C]">
                  <tr>
                    <th className="px-4 py-3 font-medium">No. Transaksi</th>
                    <th className="px-4 py-3 font-medium">Waktu (WIB)</th>
                    <th className="px-4 py-3 font-medium">Pelanggan / Hewan</th>
                    <th className="px-4 py-3 font-medium text-center">Item</th>
                    <th className="px-4 py-3 font-medium">Metode</th>
                    <th className="px-4 py-3 font-medium text-right">HPP</th>
                    <th className="px-4 py-3 font-medium text-right">Grand Total</th>
                    <th className="px-4 py-3 font-medium text-right">Est. Laba</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EEE9]">
                  {data.items.map((t) => (
                    <tr key={t.id} className="hover:bg-[#FAF8F5]/60">
                      <td className="px-4 py-3 font-mono font-semibold text-[#8C5647]">
                        <Link href={`/transactions/${t.id}`} className="hover:underline">
                          {t.transaction_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-[#75625C]">{formatDateTimeWIB(t.transaction_date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#2D1E1A]">{t.customer_name || "-"}</div>
                        {t.pet_name && (
                          <div className="text-[11px] text-[#75625C]">
                            {t.pet_name} {t.pet_type ? `(${t.pet_type})` : ""}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">{t.item_count}</td>
                      <td className="px-4 py-3">{PAYMENT_LABEL[t.payment_method]}</td>
                      <td className="px-4 py-3 text-right text-[#75625C]">{formatRupiah(t.total_cost)}</td>
                      <td className="px-4 py-3 text-right font-bold text-[#2D1E1A]">{formatRupiah(t.grand_total)}</td>
                      <td className="px-4 py-3 text-right font-medium text-emerald-700">
                        {t.status === "completed" ? formatRupiah(grossProfit(t)) : "-"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={t.status === "completed" ? "green" : "red"}>
                          {t.status === "completed" ? "Selesai" : "Dibatalkan"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5 whitespace-nowrap">
                          <Link href={`/transactions/${t.id}`} className="rounded-md border border-[#DDD2C9] px-2 py-1 text-[11px] font-semibold text-[#2D1E1A] hover:bg-[#F3EEE9]">Detail</Link>
                          <Link href={`/transactions/${t.id}/receipt`} className="rounded-md bg-[#8C5647] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#7A4A3D]">Cetak Ulang</Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />
          </div>
        )}
      </div>
    </AppShell>
  );
}
