"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Calculator } from "lucide-react";
import {
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  PRODUCT_TYPES,
  PRODUCT_UNITS,
  type Category,
  type PaymentMethod,
  type Product,
  type ProductType,
  type ProductUnit,
} from "@/types";
import { apiGet, apiPost, apiPut } from "@/lib/api/client";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { unitCostFromTotal } from "@/lib/calc";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";

interface ProductFormProps {
  mode: "create" | "edit";
  initial?: Product;
  initialSku?: string;
  defaultMinStock?: number;
  categories: Category[];
}

export function ProductForm({ mode, initial, initialSku = "", defaultMinStock = 5, categories }: ProductFormProps) {
  const router = useRouter();
  const [sku, setSku] = useState(initial?.sku ?? initialSku);
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [type, setType] = useState<ProductType>(initial?.type ?? "Makanan");
  const [unit, setUnit] = useState<ProductUnit>(initial?.unit ?? "pcs");
  const [costPrice, setCostPrice] = useState<number>(initial?.cost_price ?? 0);
  const [sellingPrice, setSellingPrice] = useState<number>(initial?.selling_price ?? 0);
  const [stock, setStock] = useState<number>(initial?.stock ?? 0);
  const [minStock, setMinStock] = useState<number>(initial?.min_stock ?? defaultMinStock);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);

  // Hitung cepat dari total modal awal
  const [totalCapital, setTotalCapital] = useState<number>(0);
  const [recordCapital, setRecordCapital] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [saving, setSaving] = useState(false);

  const profit = sellingPrice - costPrice;
  const margin = marginPercent(sellingPrice, costPrice);

  const regenSku = async () => {
    try {
      const res = await apiGet<{ sku: string }>("/api/products/generate-sku");
      setSku(res.sku);
    } catch {
      toast.error("Gagal membuat SKU baru");
    }
  };

  const applyQuickCalc = () => {
    if (stock <= 0 || totalCapital <= 0) {
      toast.info("Isi stok awal dan total modal terlebih dahulu");
      return;
    }
    setCostPrice(unitCostFromTotal(totalCapital, stock));
    toast.success("HPP per unit dihitung otomatis");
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
        type,
        unit,
        cost_price: costPrice,
        selling_price: sellingPrice,
        stock,
        min_stock: minStock,
        description,
        is_active: isActive,
        ...(mode === "create"
          ? {
              record_initial_capital: recordCapital,
              initial_capital_total: totalCapital > 0 ? totalCapital : costPrice * stock,
              initial_payment_method: paymentMethod,
            }
          : {}),
      };
      if (mode === "create") {
        await apiPost("/api/products", payload);
        toast.success("Produk berhasil ditambahkan");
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

  const productCats = categories.filter((c) => c.type === "product" || c.type === "all");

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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
            <label className="block text-xs font-medium mb-1">Jenis Produk</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as ProductType)}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm"
            >
              {PRODUCT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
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
            <label className="block text-xs font-medium mb-1">HPP / Unit (Rp)</label>
            <input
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
            <input
              required
              type="number"
              min={0}
              value={sellingPrice}
              onChange={(e) => setSellingPrice(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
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
              <Calculator className="h-4 w-4 text-[#8C5647]" /> Hitung Cepat Modal Awal
            </h3>
            <div>
              <label className="block text-xs font-medium mb-1">Total Modal Dikeluarkan (Rp)</label>
              <input
                type="number"
                min={0}
                value={totalCapital || ""}
                onChange={(e) => setTotalCapital(Math.max(0, parseInt(e.target.value, 10) || 0))}
                placeholder="Mis. 500000"
                className="h-9 w-full rounded-lg border border-[#DDD2C9] px-3 text-xs"
              />
            </div>
            <Button type="button" size="sm" variant="outline" className="w-full" onClick={applyQuickCalc}>
              Hitung HPP / Unit Otomatis
            </Button>

            <div className="border-t border-[#F3EEE9] pt-3 space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordCapital}
                  onChange={(e) => setRecordCapital(e.target.checked)}
                  className="h-4 w-4 accent-[#8C5647]"
                />
                Catat Modal Stok Awal ke Pengeluaran (Kulakan)
              </label>
              {recordCapital && (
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
              )}
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
