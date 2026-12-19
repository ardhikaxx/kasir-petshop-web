"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Calculator, CheckCircle2, EyeOff, RefreshCw } from "lucide-react";
import {
  EXPENSE_LABEL,
  INITIAL_CAPITAL_CATEGORIES,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  PRODUCT_TYPES,
  PRODUCT_UNITS,
  type Category,
  type InitialCapitalCategory,
  type PaymentMethod,
  type Product,
  type ProductInitialCapitalStatus,
  type ProductType,
  type ProductUnit,
} from "@/types";
import { apiGet, apiPost, apiPut } from "@/lib/api/client";
import { formatDateTimeWIB, todayKey } from "@/utils/date";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/States";
import CurrencyInput from "@/components/CurrencyInput";

interface ProductFormProps {
  mode: "create" | "edit";
  initial?: Product;
  initialSku?: string;
  defaultMinStock?: number;
  categories: Category[];
  initialCapitalStatus?: ProductInitialCapitalStatus;
  onInitialCapitalUpdated?: (status: ProductInitialCapitalStatus) => void;
}

export function ProductForm({
  mode,
  initial,
  initialSku = "",
  defaultMinStock = 5,
  categories,
  initialCapitalStatus,
  onInitialCapitalUpdated,
}: ProductFormProps) {
  const router = useRouter();
  const [sku, setSku] = useState(initial?.sku ?? initialSku);
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [type] = useState<ProductType>(initial?.type ?? "Lainnya");
  const [unit, setUnit] = useState<ProductUnit>(initial?.unit ?? "pcs");
  const [costPrice, setCostPrice] = useState<number>(initial?.cost_price ?? 0);
  const [sellingPrice, setSellingPrice] = useState<number>(initial?.selling_price ?? 0);
  const [stock, setStock] = useState<number>(initial?.stock ?? 0);
  const [minStock, setMinStock] = useState<number>(initial?.min_stock ?? defaultMinStock);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);

  const [recordCapital, setRecordCapital] = useState(true);
  const [capitalCategory, setCapitalCategory] = useState<InitialCapitalCategory>("kulakan");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [saving, setSaving] = useState(false);

  // Status & form pencatatan modal stok awal susulan (khusus mode edit)
  const [capStatus, setCapStatus] = useState<ProductInitialCapitalStatus | undefined>(initialCapitalStatus);
  const [retroDate, setRetroDate] = useState(initialCapitalStatus?.suggested_date ?? todayKey());
  const [retroAmount, setRetroAmount] = useState<number>(initialCapitalStatus?.suggested_amount ?? (initial ? initial.cost_price * initial.stock : 0));
  const [retroCategory, setRetroCategory] = useState<InitialCapitalCategory>("kulakan");
  const [retroMethod, setRetroMethod] = useState<PaymentMethod>("cash");
  const [retroNotes, setRetroNotes] = useState("");
  const [retroSaving, setRetroSaving] = useState(false);

  const profit = sellingPrice - costPrice;
  const margin = marginPercent(sellingPrice, costPrice);
  const totalInitialCapital = costPrice * stock;
  const canRecordCapital = stock > 0 && costPrice > 0;
  const willRecordCapital = recordCapital && canRecordCapital;

  const priceOptions = costPrice > 0 ? [10, 20, 30].map((m) => ({ m, price: Math.ceil((costPrice * (1 + m / 100)) / 500) * 500 })) : [];

  const regenSku = async () => {
    try {
      const res = await apiGet<{ sku: string }>("/api/products/generate-sku");
      setSku(res.sku);
    } catch {
      toast.error("Gagal membuat SKU baru");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        category_id: categoryId || null,
        sku,
        barcode,
        name,
        type: derivedType,
        unit,
        cost_price: costPrice,
        selling_price: sellingPrice,
        stock,
        min_stock: minStock,
        description,
        is_active: isActive,
        ...(mode === "create"
          ? {
              record_initial_capital: willRecordCapital,
              initial_capital_total: totalInitialCapital,
              initial_capital_category: capitalCategory,
              initial_payment_method: paymentMethod,
            }
          : {}),
      };
      if (mode === "create") {
        await apiPost("/api/products", payload);
        toast.success(willRecordCapital ? "Produk & modal stok awal berhasil disimpan" : "Produk berhasil ditambahkan");
      } else {
        await apiPut(`/api/products/${initial!.id}`, payload);
        toast.success("Produk berhasil diperbarui");
      }
      router.push("/products");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan produk");
    } finally {
      setSaving(false);
    }
  };

  const handleRecordRetroCapital = async () => {
    if (!initial) return;
    if (retroAmount <= 0) {
      toast.error("Nominal modal harus lebih dari 0");
      return;
    }
    setRetroSaving(true);
    try {
      const res = await apiPost<{ status: ProductInitialCapitalStatus }>(`/api/products/${initial.id}/initial-capital`, {
        action: "record",
        expense_date: retroDate,
        amount: retroAmount,
        category: retroCategory,
        payment_method: retroMethod,
        notes: retroNotes,
      });
      setCapStatus(res.status);
      onInitialCapitalUpdated?.(res.status);
      toast.success("Modal stok awal berhasil dicatat ke Modal & Pengeluaran");
    } catch (err) {
      toast.error((err as Error).message || "Gagal mencatat modal stok awal");
    } finally {
      setRetroSaving(false);
    }
  };

  const handleToggleSkipCapital = async (action: "skip" | "unskip") => {
    if (!initial) return;
    setRetroSaving(true);
    try {
      const res = await apiPost<{ status: ProductInitialCapitalStatus }>(`/api/products/${initial.id}/initial-capital`, { action });
      setCapStatus(res.status);
      onInitialCapitalUpdated?.(res.status);
      toast.success(action === "skip" ? "Pengingat modal stok awal disembunyikan" : "Pengingat modal stok awal diaktifkan kembali");
    } catch (err) {
      toast.error((err as Error).message || "Gagal memperbarui status pengingat");
    } finally {
      setRetroSaving(false);
    }
  };

  const productCats = categories.filter((c) => c.type === "product" || c.type === "all");
  // Jenis produk otomatis mengikuti nama kategori (tidak perlu diisi manual).
  const catName = productCats.find((c) => c.id === categoryId)?.name;
  const derivedType: ProductType = (PRODUCT_TYPES as readonly string[]).includes(catName ?? "") ? (catName as ProductType) : type;

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="lg:col-span-8 rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium mb-1">SKU Produk</label>
            <div className="flex gap-2">
              <input
                required
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="h-10 flex-1 rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm"
              />
              {mode === "create" && (
                <Button type="button" variant="outline" size="md" onClick={regenSku} title="Generate SKU">
                  <RefreshCw className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Barcode (Kompatibel USB Scanner)</label>
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="Scan atau ketik barcode"
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Nama Produk</label>
          <input
            required
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mis. Royal Canin Kitten 2kg"
            className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium mb-1">Kategori</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm"
            >
              <option value="">-- Tanpa Kategori --</option>
              {productCats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Satuan</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as ProductUnit)}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm"
            >
              {PRODUCT_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-medium mb-1">Modal per pcs (Rp)</label>
            <CurrencyInput
              required
              type="number"
              min={0}
              value={costPrice}
              onChange={(e) => setCostPrice(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Harga Jual (Rp)</label>
            <CurrencyInput
              required
              type="number"
              min={0}
              value={sellingPrice}
              onChange={(e) => setSellingPrice(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
            {priceOptions.length > 0 && (
              <div className="mt-1.5">
                <p className="mb-1 text-[10px] leading-tight text-[#75625C]">
                  Pilihan harga jual otomatis (modal + untung). Klik salah satu:
                </p>
                <div className="flex flex-wrap gap-1">
                {priceOptions.map(({ m, price }) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSellingPrice(price)}
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${sellingPrice === price ? "border-[#8C5647] bg-[#8C5647] text-white" : "border-[#DDD2C9] text-[#75625C] hover:bg-[#F3EEE9]"}`}
                  >
                    +{m}% · {formatRupiah(price)}
                  </button>
                ))}
                </div>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{mode === "create" ? "Stok Awal" : "Stok Saat Ini"}</label>
            <input
              required
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Minimum Stok</label>
            <input
              required
              type="number"
              min={0}
              value={minStock}
              onChange={(e) => setMinStock(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Deskripsi (Opsional)</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-[#8C5647]" />
          Produk Aktif (Tampil di Kasir POS)
        </label>

        <div className="flex justify-end gap-2 border-t border-[#E6DDD6] pt-4">
          <Button type="button" variant="outline" onClick={() => router.push("/products")}>
            Batal
          </Button>
          <Button type="submit" loading={saving}>
            {mode === "create" ? "Simpan Produk" : "Perbarui Produk"}
          </Button>
        </div>
      </div>

      {/* Panel Kanan: Kalkulator Langsung & Modal Awal */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#2D1E1A]">Kalkulator Keuntungan</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#75625C]">Keuntungan / Unit</span>
              <span className={`font-bold ${profit >= 0 ? "text-emerald-700" : "text-red-700"}`}>{formatRupiah(profit)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#75625C]">Margin Keuntungan</span>
              <span className="font-bold text-[#8C5647]">{formatPercent(margin)}</span>
            </div>
            <div className="flex justify-between border-t border-[#F3EEE9] pt-2">
              <span className="text-[#75625C]">Total Modal Stok</span>
              <span className="font-bold text-[#2D1E1A]">{formatRupiah(costPrice * stock)}</span>
            </div>
          </div>
        </div>

        {mode === "create" && (
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#2D1E1A] flex items-center gap-1.5">
              <Calculator className="h-4 w-4 text-[#8C5647]" /> Modal Stok Awal
            </h3>
            <div className="space-y-2.5">
              <label className={`inline-flex items-start gap-2 text-xs font-medium ${canRecordCapital ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
                <input
                  type="checkbox"
                  checked={willRecordCapital}
                  disabled={!canRecordCapital}
                  onChange={(e) => setRecordCapital(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#8C5647]"
                />
                <span>Catat modal stok awal ke Modal &amp; Pengeluaran</span>
              </label>

              {willRecordCapital && (
                <div className="space-y-2.5">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                    <div className="flex items-center justify-between gap-2">
                      <span>Akan tercatat otomatis</span>
                      <span className="font-bold">{formatRupiah(totalInitialCapital)}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-800/80">
                      {stock} {unit} × {formatRupiah(costPrice)}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#75625C] mb-1">Kategori Modal</label>
                    <select
                      value={capitalCategory}
                      onChange={(e) => setCapitalCategory(e.target.value as InitialCapitalCategory)}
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
                    <label className="block text-[11px] font-medium text-[#75625C] mb-1">Metode Pembayaran</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="h-9 w-full rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {PAYMENT_LABEL[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {!canRecordCapital && (
                <p className="text-[11px] leading-relaxed text-[#75625C]">
                  Isi <strong>Modal per pcs</strong> dan <strong>Stok Awal</strong> lebih dari 0 agar modal stok awal otomatis tercatat ke Modal &amp; Pengeluaran.
                </p>
              )}

              {canRecordCapital && !recordCapital && (
                <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                  Modal stok awal tidak dicatat ke Modal &amp; Pengeluaran sekarang. HPP penjualan tetap terhitung, dan Anda tetap bisa mencatatnya susulan lewat halaman Edit Produk.
                </p>
              )}
            </div>
          </div>
        )}

        {mode === "edit" && capStatus && (
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#2D1E1A] flex items-center gap-1.5">
                <Calculator className="h-4 w-4 text-[#8C5647]" /> Modal Stok Awal
              </h3>
              {capStatus.recorded ? (
                <Badge tone="green">Tercatat</Badge>
              ) : capStatus.skipped ? (
                <Badge tone="gray">Diabaikan</Badge>
              ) : (
                <Badge tone="yellow">Belum Tercatat</Badge>
              )}
            </div>

            {capStatus.recorded && capStatus.expense ? (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Sudah masuk di Modal &amp; Pengeluaran
                  </div>
                  <div className="flex justify-between text-[#2D1E1A]">
                    <span className="text-[#75625C]">Nominal</span>
                    <span className="font-bold">{formatRupiah(capStatus.expense.amount)}</span>
                  </div>
                  <div className="flex justify-between text-[#2D1E1A]">
                    <span className="text-[#75625C]">Kategori</span>
                    <span className="font-medium">{EXPENSE_LABEL[capStatus.expense.category]}</span>
                  </div>
                  <div className="flex justify-between text-[#2D1E1A]">
                    <span className="text-[#75625C]">Metode</span>
                    <span>{PAYMENT_LABEL[capStatus.expense.payment_method]}</span>
                  </div>
                  <div className="flex justify-between text-[#2D1E1A]">
                    <span className="text-[#75625C]">Tanggal</span>
                    <span>{formatDateTimeWIB(capStatus.expense.expense_date)}</span>
                  </div>
                </div>
                <Link
                  href="/expenses"
                  className="inline-flex items-center text-xs font-medium text-[#8C5647] hover:underline"
                >
                  Lihat di Modal &amp; Pengeluaran →
                </Link>
              </div>
            ) : capStatus.skipped ? (
              <div className="space-y-2.5 text-xs">
                <p className="text-[#75625C] leading-relaxed">
                  Pengingat modal stok awal untuk produk ini sedang disembunyikan (dianggap sudah dicatat manual).
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={retroSaving}
                  onClick={() => handleToggleSkipCapital("unskip")}
                  className="w-full"
                >
                  Tampilkan Form Catat Susulan
                </Button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-amber-900 flex gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                  <div>
                    {capStatus.source === "initial_movement" ? (
                      <>
                        Berdasarkan stok awal: <strong>{capStatus.suggested_quantity} {unit}</strong> ×{" "}
                        <strong>{formatRupiah(capStatus.suggested_cost_price)}</strong>. Mencatat di sini{" "}
                        <strong>tidak mengubah stok</strong>.
                      </>
                    ) : capStatus.source === "current_stock" ? (
                      <>
                        Berdasarkan stok saat ini: <strong>{capStatus.suggested_quantity} {unit}</strong> ×{" "}
                        <strong>{formatRupiah(capStatus.suggested_cost_price)}</strong>. Mencatat di sini{" "}
                        <strong>tidak mengubah stok</strong>.
                      </>
                    ) : (
                      <>Stok awal belum tercatat. Anda dapat mengisi nominal modal secara manual tanpa mengubah stok.</>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#75625C] mb-1">Tanggal</label>
                    <input
                      type="date"
                      value={retroDate}
                      onChange={(e) => setRetroDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-[#DDD2C9] px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#75625C] mb-1">Nominal Modal (Rp)</label>
                    <CurrencyInput
                      type="number"
                      min={1}
                      value={retroAmount}
                      onChange={(e) => setRetroAmount(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="h-9 w-full rounded-lg border border-[#DDD2C9] px-2.5 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#75625C] mb-1">Kategori</label>
                    <select
                      value={retroCategory}
                      onChange={(e) => setRetroCategory(e.target.value as InitialCapitalCategory)}
                      className="h-9 w-full rounded-lg border border-[#DDD2C9] bg-white px-2 text-xs"
                    >
                      {INITIAL_CAPITAL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {EXPENSE_LABEL[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#75625C] mb-1">Metode</label>
                    <select
                      value={retroMethod}
                      onChange={(e) => setRetroMethod(e.target.value as PaymentMethod)}
                      className="h-9 w-full rounded-lg border border-[#DDD2C9] bg-white px-2 text-xs"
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
                  <label className="block text-[11px] font-medium text-[#75625C] mb-1">Catatan (Opsional)</label>
                  <input
                    type="text"
                    value={retroNotes}
                    onChange={(e) => setRetroNotes(e.target.value)}
                    placeholder="Kosongkan untuk catatan otomatis"
                    className="h-9 w-full rounded-lg border border-[#DDD2C9] px-2.5 text-xs"
                  />
                </div>

                <Button
                  type="button"
                  size="sm"
                  loading={retroSaving}
                  disabled={retroAmount <= 0}
                  onClick={handleRecordRetroCapital}
                  className="w-full"
                >
                  Catat ke Modal &amp; Pengeluaran
                </Button>

                <button
                  type="button"
                  disabled={retroSaving}
                  onClick={() => handleToggleSkipCapital("skip")}
                  className="flex w-full items-center justify-center gap-1.5 py-1 text-[11px] text-[#75625C] hover:text-[#2D1E1A] cursor-pointer disabled:opacity-50"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Sudah dicatat manual? Sembunyikan pengingat
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
