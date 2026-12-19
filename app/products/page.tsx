"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Edit, Plus, Power, Search, Trash2, Wallet } from "lucide-react";
import {
  EXPENSE_LABEL,
  INITIAL_CAPITAL_CATEGORIES,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  type Category,
  type InitialCapitalCategory,
  type Paginated,
  type PaymentMethod,
  type Product,
  type UnrecordedInitialCapitalItem,
} from "@/types";
import { apiDelete, apiGet, apiPost } from "@/lib/api/client";
import { formatDateWIB, todayKey } from "@/utils/date";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { stockStatus } from "@/lib/stock";
import { confirmDialog, toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";

interface UnrecordedRes {
  items: UnrecordedInitialCapitalItem[];
  count: number;
  total_amount: number;
}

function ProductsContent() {
  const [data, setData] = useState<(Paginated<Product> & { categories: Category[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [stock, setStock] = useState("all");
  const [page, setPage] = useState(1);

  // Modal & banner rekap modal stok awal produk lama yang belum tercatat
  const [unrecorded, setUnrecorded] = useState<UnrecordedRes | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState<InitialCapitalCategory>("kulakan");
  const [bulkMethod, setBulkMethod] = useState<PaymentMethod>("cash");
  const [bulkDateMode, setBulkDateMode] = useState<"product_created" | "custom">("product_created");
  const [bulkDate, setBulkDate] = useState(todayKey());
  const [bulkSkipUnselected, setBulkSkipUnselected] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  const loadUnrecorded = useCallback(async () => {
    try {
      const res = await apiGet<UnrecordedRes>("/api/products/unrecorded-capital");
      setUnrecorded(res);
    } catch {
      /* abaikan error minor banner agar daftar produk tetap tampil */
    }
  }, []);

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

  useEffect(() => {
    let active = true;
    apiGet<UnrecordedRes>("/api/products/unrecorded-capital")
      .then((res) => {
        if (active) setUnrecorded(res);
      })
      .catch(() => {
        /* abaikan error minor banner agar daftar produk tetap tampil */
      });
    return () => {
      active = false;
    };
  }, []);

  const openBulkModal = () => {
    if (!unrecorded) return;
    setSelectedIds(new Set(unrecorded.items.map((it) => it.product_id)));
    setBulkCategory("kulakan");
    setBulkMethod("cash");
    setBulkDateMode("product_created");
    setBulkDate(todayKey());
    setBulkSkipUnselected(false);
    setBulkOpen(true);
  };

  const toggleBulkItem = (pid: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const toggleBulkAll = () => {
    if (!unrecorded) return;
    if (selectedIds.size === unrecorded.items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(unrecorded.items.map((it) => it.product_id)));
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unrecorded) return;
    const chosen = unrecorded.items.filter((it) => selectedIds.has(it.product_id));
    const skipped = bulkSkipUnselected
      ? unrecorded.items.filter((it) => !selectedIds.has(it.product_id)).map((it) => it.product_id)
      : [];
    if (chosen.length === 0 && skipped.length === 0) {
      toast.error("Pilih minimal satu produk untuk dicatat atau centang opsi sembunyikan pengingat");
      return;
    }
    setBulkSaving(true);
    try {
      const res = await apiPost<{
        recorded_count: number;
        skipped_existing_count: number;
        ignored_count: number;
        total_amount: number;
      }>("/api/products/unrecorded-capital", {
        items: chosen.map((it) => ({ product_id: it.product_id, amount: it.suggested_amount })),
        skip_product_ids: skipped,
        category: bulkCategory,
        payment_method: bulkMethod,
        date_mode: bulkDateMode,
        ...(bulkDateMode === "custom" ? { expense_date: bulkDate } : {}),
      });
      const parts: string[] = [];
      if (res.recorded_count > 0) {
        parts.push(`${res.recorded_count} produk dicatat ke Modal & Pengeluaran (${formatRupiah(res.total_amount)})`);
      }
      if (res.ignored_count > 0) {
        parts.push(`${res.ignored_count} pengingat disembunyikan`);
      }
      toast.success(parts.join(" · ") || "Tidak ada perubahan yang perlu disimpan");
      setBulkOpen(false);
      await loadUnrecorded();
    } catch (err) {
      toast.error((err as Error).message || "Gagal mencatat modal produk lama");
    } finally {
      setBulkSaving(false);
    }
  };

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
      loadUnrecorded();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const catName = (id?: string | null) => data?.categories.find((c) => c.id === id)?.name ?? "-";
  const unrecordedItems = unrecorded?.items ?? [];
  const selectedTotal = unrecordedItems
    .filter((it) => selectedIds.has(it.product_id))
    .reduce((sum, it) => sum + it.suggested_amount, 0);
  const unselectedCount = Math.max(0, unrecordedItems.length - selectedIds.size);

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

      {unrecorded && unrecorded.count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-950">
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <div className="font-semibold">
                Ada {unrecorded.count} produk yang modal stok awalnya belum tercatat di Modal &amp; Pengeluaran
              </div>
              <div className="mt-0.5 text-[11px] text-amber-900/80">
                Estimasi total <strong>{formatRupiah(unrecorded.total_amount)}</strong>. Mencatat susulan di sini tidak akan mengubah stok produk.
              </div>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={openBulkModal}>
            <Wallet className="h-3.5 w-3.5" /> Catat Modal Produk Lama
          </Button>
        </div>
      )}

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
                          {p.unit}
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

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Catat Modal Stok Awal Produk Lama"
        subtitle="Pilih produk yang modal stok awalnya terlewat. Stok saat ini tidak akan berubah."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleBulkSubmit} className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
            Jika ada produk yang sebelumnya sudah pernah Anda catat secara manual di menu <strong>Modal &amp; Pengeluaran</strong>, lepas centangnya agar tidak tercatat dua kali.
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kategori Modal</label>
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value as InitialCapitalCategory)}
                className="h-9 w-full rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
              >
                {INITIAL_CAPITAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Metode Pembayaran</label>
              <select
                value={bulkMethod}
                onChange={(e) => setBulkMethod(e.target.value as PaymentMethod)}
                className="h-9 w-full rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_LABEL[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal Pencatatan</label>
              <select
                value={bulkDateMode}
                onChange={(e) => setBulkDateMode(e.target.value as "product_created" | "custom")}
                className="h-9 w-full rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
              >
                <option value="product_created">Ikuti tanggal input produk</option>
                <option value="custom">Gunakan tanggal tertentu</option>
              </select>
            </div>
          </div>

          {bulkDateMode === "custom" && (
            <div className="max-w-xs">
              <label className="block text-xs font-medium mb-1">Pilih Tanggal</label>
              <input
                required
                type="date"
                value={bulkDate}
                onChange={(e) => setBulkDate(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#DDD2C9] px-2.5 text-xs"
              />
            </div>
          )}

          <div className="rounded-lg border border-[#E6DDD6] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E6DDD6] bg-[#FAF8F5] px-3 py-2 text-xs">
              <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={unrecordedItems.length > 0 && selectedIds.size === unrecordedItems.length}
                  onChange={toggleBulkAll}
                  className="h-4 w-4 accent-[#8C5647]"
                />
                Pilih Semua ({selectedIds.size}/{unrecordedItems.length})
              </label>
              <span className="font-bold text-[#8C5647]">Total terpilih: {formatRupiah(selectedTotal)}</span>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[#F3EEE9]">
              {unrecordedItems.map((it) => {
                const checked = selectedIds.has(it.product_id);
                return (
                  <label
                    key={it.product_id}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 text-xs cursor-pointer transition-colors ${checked ? "bg-white hover:bg-[#FAF8F5]/60" : "bg-[#FAF8F5]/50 opacity-70 hover:opacity-100"}`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBulkItem(it.product_id)}
                        className="mt-0.5 h-4 w-4 accent-[#8C5647] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#2D1E1A] truncate">{it.name}</div>
                        <div className="text-[11px] text-[#75625C]">
                          <span className="font-mono">{it.sku}</span> · Input {formatDateWIB(it.created_at)} ·{" "}
                          {it.source === "initial_movement" ? "Stok awal" : "Stok saat ini"}:{" "}
                          <strong>
                            {it.suggested_quantity} {it.unit}
                          </strong>{" "}
                          × {formatRupiah(it.suggested_cost_price)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-bold text-[#2D1E1A] shrink-0">{formatRupiah(it.suggested_amount)}</div>
                  </label>
                );
              })}
            </div>
          </div>

          {unselectedCount > 0 && (
            <label className="inline-flex items-start gap-2 text-xs text-[#75625C] cursor-pointer">
              <input
                type="checkbox"
                checked={bulkSkipUnselected}
                onChange={(e) => setBulkSkipUnselected(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#8C5647]"
              />
              <span>
                Tandai <strong>{unselectedCount} produk</strong> yang tidak dicentang sebagai sudah dicatat manual (sembunyikan dari pengingat ini)
              </span>
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DDD6] pt-3">
            <div className="text-xs text-[#75625C]">
              Dipilih: <strong>{selectedIds.size} produk</strong> ·{" "}
              <strong className="text-[#8C5647]">{formatRupiah(selectedTotal)}</strong>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>
                Batal
              </Button>
              <Button type="submit" loading={bulkSaving} disabled={selectedIds.size === 0 && !bulkSkipUnselected}>
                {selectedIds.size > 0
                  ? `Catat ${selectedIds.size} Produk ke Modal`
                  : "Sembunyikan Pengingat"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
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
