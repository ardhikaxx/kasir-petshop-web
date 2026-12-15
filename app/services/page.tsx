"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit, Plus, Power, Search, Trash2 } from "lucide-react";
import type { Category, Paginated, Service } from "@/types";
import { apiDelete, apiGet, apiPost } from "@/lib/api/client";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { confirmDialog, toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";

function ServicesContent() {
  const [data, setData] = useState<(Paginated<Service> & { categories: Category[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    try {
      const sp = new URLSearchParams({ page: String(page) });
      if (q) sp.set("q", q);
      const res = await apiGet<Paginated<Service> & { categories: Category[] }>(`/api/services?${sp.toString()}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat layanan");
    } finally {
      setLoading(false);
    }
  }, [page, q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (s: Service) => {
    try {
      await apiPost(`/api/services/${s.id}/toggle`);
      toast.success(`Layanan ${s.is_active ? "dinonaktifkan" : "diaktifkan"}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleDelete = async (s: Service) => {
    const ok = await confirmDialog({ title: `Hapus layanan "${s.name}"?`, text: "Layanan akan dinonaktifkan (soft delete).", confirmText: "Hapus", danger: true });
    if (!ok) return;
    try {
      await apiDelete(`/api/services/${s.id}`);
      toast.success("Layanan dihapus");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6DDD6] bg-white p-4">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75625C]" />
          <input type="text" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Cari nama atau kode layanan..." className="h-9 w-full rounded-lg border border-[#DDD2C9] pl-9 pr-3 text-xs" />
        </div>
        <Link href="/services/new">
          <Button size="sm">
            <Plus className="h-3.5 w-3.5" /> Tambah Layanan
          </Button>
        </Link>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error || !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState title="Belum ada layanan jasa" description="Tambahkan layanan seperti grooming, mandi jamur, atau konsultasi." />
      ) : (
        <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#75625C]">
                <tr>
                  <th className="px-4 py-3 font-medium">Kode</th>
                  <th className="px-4 py-3 font-medium">Nama Layanan</th>
                  <th className="px-4 py-3 font-medium">Durasi</th>
                  <th className="px-4 py-3 font-medium text-right">HPP</th>
                  <th className="px-4 py-3 font-medium text-right">Harga Jual</th>
                  <th className="px-4 py-3 font-medium text-right">Laba / Margin</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EEE9]">
                {data.items.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="px-4 py-3 font-mono font-semibold text-[#8C5647]">{s.code}</td>
                    <td className="px-4 py-3 font-semibold text-[#2D1E1A]">{s.name}</td>
                    <td className="px-4 py-3 text-[#75625C]">{s.estimated_duration ? `${s.estimated_duration} menit` : "-"}</td>
                    <td className="px-4 py-3 text-right">{formatRupiah(s.cost_price)}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatRupiah(s.price)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-medium">
                      {formatRupiah(s.price - s.cost_price)} ({formatPercent(marginPercent(s.price, s.cost_price))})
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={s.is_active ? "green" : "gray"}>{s.is_active ? "Aktif" : "Nonaktif"}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link href={`/services/${s.id}/edit`} className="rounded-lg p-1.5 text-[#8C5647] hover:bg-[#FAF8F5]">
                          <Edit className="h-3.5 w-3.5" />
                        </Link>
                        <button type="button" onClick={() => handleToggle(s)} className="rounded-lg p-1.5 text-[#75625C] hover:bg-[#FAF8F5] cursor-pointer">
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDelete(s)} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
  );
}

export default function ServicesPage() {
  return (
    <AppShell title="Layanan Jasa Pet Shop" subtitle="Grooming, penitipan, konsultasi, dan layanan tanpa stok fisik">
      <PinGate feature="services">
        <ServicesContent />
      </PinGate>
    </AppShell>
  );
}
