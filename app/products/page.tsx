"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit, Plus, Power, Search, Trash2 } from "lucide-react";
import type { Category, Paginated, Product } from "@/types";
import { apiDelete, apiGet, apiPost } from "@/lib/api/client";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { stockStatus } from "@/lib/stock";
import { confirmDialog, toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";

function ProductsContent() {
  const [data, setData] = useState<(Paginated<Product> & { categories: Category[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [stock, setStock] = useState("all");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    try {
      const sp = new URLSearchParams({ page: String(page), stock });
      if (q) sp.set("q", q);
      if (categoryId) sp.set("category_id", categoryId);
      const res = await apiGet<Paginated<Product> & { categories: Category[] }>(`/api/products?${sp.toString()}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat produk");
    } finally {
      setLoading(false);
    }
  }, [page, q, categoryId, stock]);

  useEffect(() => {
    load();
  }, [load]);

  const handleToggle = async (p: Product) => {
    try {
      await apiPost(`/api/products/${p.id}/toggle`);
      toast.success(`Produk ${p.is_active ? "dinonaktifkan" : "diaktifkan"}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleDelete = async (p: Product) => {
    const ok = await confirmDialog({
      title: `Hapus "${p.name}"?`,
      text: "Jika produk pernah digunakan dalam transaksi, produk akan dinonaktifkan (soft delete).",
      confirmText: "Hapus",
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await apiDelete<{ mode: "soft" | "hard" }>(`/api/products/${p.id}`);
      toast.success(res.mode === "soft" ? "Produk dinonaktifkan (soft delete)" : "Produk dihapus permanen");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const catName = (id?: string | null) => data?.categories.find((c) => c.id === id)?.name ?? "-";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6DDD6] bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75625C]" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Cari nama, SKU, atau barcode..."
              className="h-9 w-full rounded-lg border border-[#DDD2C9] pl-9 pr-3 text-xs"
            />
          </div>
          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
          >
            <option value="">Semua Kategori</option>
            {data?.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={stock}
            onChange={(e) => {
              setStock(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
          >
            <option value="all">Semua Status Stok</option>
            <option value="available">Tersedia</option>
            <option value="low">Stok Menipis</option>
            <option value="out">Stok Habis</option>
          </select>
        </div>
        <Link href="/products/new">
          <Button size="sm">
            <Plus className="h-3.5 w-3.5" /> Tambah Produk
          </Button>
        </Link>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error || !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Belum ada produk"
          description="Tambahkan produk pertama Anda untuk mulai berjualan di Kasir POS."
          action={
            <Link href="/products/new">
              <Button size="sm">
                <Plus className="h-3.5 w-3.5" /> Tambah Produk
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#75625C]">
                <tr>
                  <th className="px-4 py-3 font-medium">SKU / Barcode</th>
                  <th className="px-4 py-3 font-medium">Produk</th>
                  <th className="px-4 py-3 font-medium">Kategori / Jenis</th>
                  <th className="px-4 py-3 font-medium text-right">HPP</th>
                  <th className="px-4 py-3 font-medium text-right">Harga Jual</th>
                  <th className="px-4 py-3 font-medium text-right">Laba / Margin</th>
                  <th className="px-4 py-3 font-medium text-center">Stok</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EEE9]">
                {data.items.map((p) => {
                  const st = stockStatus(p);
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F5]/60">
                      <td className="px-4 py-3 font-mono">
                        <div className="font-semibold text-[#8C5647]">{p.sku}</div>
                        {p.barcode && <div className="text-[11px] text-[#75625C]">{p.barcode}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#2D1E1A]">{p.name}</div>
                        {p.description && <div className="line-clamp-1 text-[11px] text-[#75625C]">{p.description}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div>{catName(p.category_id)}</div>
                        <div className="text-[11px] text-[#75625C]">
                          {p.type} · {p.unit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">{formatRupiah(p.cost_price)}</td>
                      <td className="px-4 py-3 text-right font-bold">{formatRupiah(p.selling_price)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="font-medium text-emerald-700">{formatRupiah(p.selling_price - p.cost_price)}</div>
                        <div className="text-[11px] text-[#75625C]">{formatPercent(marginPercent(p.selling_price, p.cost_price))}</div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge tone={st === "available" ? "green" : st === "low" ? "yellow" : "red"}>
                          {p.stock} {p.unit}
                        </Badge>
                        <div className="mt-0.5 text-[10px] text-[#75625C]">Min: {p.min_stock}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={p.is_active ? "green" : "gray"}>{p.is_active ? "Aktif" : "Nonaktif"}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link href={`/products/${p.id}/edit`} className="rounded-lg p-1.5 text-[#8C5647] hover:bg-[#FAF8F5]" title="Edit">
                            <Edit className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleToggle(p)}
                            className="rounded-lg p-1.5 text-[#75625C] hover:bg-[#FAF8F5] cursor-pointer"
                            title="Aktif/Nonaktif"
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />
        </div>
      )}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <AppShell title="Manajemen Produk" subtitle="Katalog produk fisik, HPP, harga jual, dan stok">
      <PinGate feature="products">
        <ProductsContent />
      </PinGate>
    </AppShell>
  );
}
