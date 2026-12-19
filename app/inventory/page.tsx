"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDownToLine, ClipboardCheck } from "lucide-react";
import { MOVEMENT_LABEL, PAYMENT_LABEL, PAYMENT_METHODS, type MovementType, type Paginated, type PaymentMethod, type StockMovement } from "@/types";
import { apiGet, apiPost } from "@/lib/api/client";
import { formatDateTimeWIB } from "@/utils/date";
import { formatRupiah } from "@/utils/money";
import { toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import CurrencyInput from "@/components/CurrencyInput";

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  stock: number;
  cost_price: number;
  unit: string;
}

function InventoryContent() {
  const spUrl = useSearchParams();
  const initialProductId = spUrl.get("product_id") ?? "";

  const [data, setData] = useState<(Paginated<StockMovement> & { products: ProductOption[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [productId, setProductId] = useState(initialProductId);
  const [type, setType] = useState<MovementType | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  // Modal Stok Masuk
  const [inOpen, setInOpen] = useState(false);
  const [inProdId, setInProdId] = useState(initialProductId);
  const [inQty, setInQty] = useState(1);
  const [inCost, setInCost] = useState(0);
  const [inRecordExp, setInRecordExp] = useState(true);
  const [inMethod, setInMethod] = useState<PaymentMethod>("cash");
  const [inInvoice, setInInvoice] = useState("");
  const [inNotes, setInNotes] = useState("");
  const [savingIn, setSavingIn] = useState(false);

  // Modal Stock Opname
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjProdId, setAdjProdId] = useState(initialProductId);
  const [adjActual, setAdjActual] = useState(0);
  const [adjReason, setAdjReason] = useState("");
  const [adjNotes, setAdjNotes] = useState("");
  const [savingAdj, setSavingAdj] = useState(false);

  const load = useCallback(async () => {
    try {
      const sp = new URLSearchParams({ page: String(page) });
      if (productId) sp.set("product_id", productId);
      if (type) sp.set("type", type);
      if (from) sp.set("from", from);
      if (to) sp.set("to", to);
      const res = await apiGet<Paginated<StockMovement> & { products: ProductOption[] }>(`/api/inventory/movements?${sp.toString()}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat mutasi stok");
    } finally {
      setLoading(false);
    }
  }, [page, productId, type, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedInProd = data?.products.find((p) => p.id === inProdId);
  const selectedAdjProd = data?.products.find((p) => p.id === adjProdId);
  const effectiveInCost = inCost > 0 ? inCost : (selectedInProd?.cost_price ?? 0);
  const canRecordInExp = Boolean(selectedInProd) && inQty > 0 && effectiveInCost > 0;
  const willRecordInExp = inRecordExp && canRecordInExp;
  const previewInTotal = effectiveInCost * inQty;

  const openStockInModal = () => {
    if (!inProdId && data?.products[0]) setInProdId(data.products[0].id);
    setInQty(1);
    setInCost(0);
    setInRecordExp(true);
    setInMethod("cash");
    setInInvoice("");
    setInNotes("");
    setInOpen(true);
  };

  const handleStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIn(true);
    try {
      await apiPost("/api/inventory/stock-in", {
        product_id: inProdId,
        quantity: inQty,
        new_cost_price: inCost > 0 ? inCost : undefined,
        record_expense: willRecordInExp,
        payment_method: inMethod,
        supplier_invoice: inInvoice,
        notes: inNotes,
        operation_key: crypto.randomUUID(),
      });
      toast.success(willRecordInExp ? "Stok masuk & modal kulakan berhasil dicatat" : "Stok masuk berhasil dicatat");
      setInOpen(false);
      load();
    } catch (err) {
      toast.error((err as Error).message || "Gagal mencatat stok masuk");
    } finally {
      setSavingIn(false);
    }
  };

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAdj(true);
    try {
      await apiPost("/api/inventory/adjust", {
        product_id: adjProdId,
        actual_stock: adjActual,
        reason: adjReason,
        notes: adjNotes,
        operation_key: crypto.randomUUID(),
      });
      toast.success("Koreksi stok berhasil disimpan");
      setAdjOpen(false);
      load();
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan koreksi stok");
    } finally {
      setSavingAdj(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6DDD6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
          >
            <option value="">Semua Produk</option>
            {data?.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as MovementType | "");
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
          >
            <option value="">Semua Tipe Mutasi</option>
            {(Object.keys(MOVEMENT_LABEL) as MovementType[]).map((k) => (
              <option key={k} value={k}>
                {MOVEMENT_LABEL[k]}
              </option>
            ))}
          </select>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!adjProdId && data?.products[0]) setAdjProdId(data.products[0].id);
              setAdjOpen(true);
            }}
          >
            <ClipboardCheck className="h-3.5 w-3.5" /> Stock Opname
          </Button>
          <Button size="sm" onClick={openStockInModal}>
            <ArrowDownToLine className="h-3.5 w-3.5" /> Catat Stok Masuk
          </Button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error || !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState title="Belum ada mutasi stok" description="Mutasi stok dari penjualan, restock, atau opname akan tercatat di sini." />
      ) : (
        <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#75625C]">
                <tr>
                  <th className="px-4 py-3 font-medium">Waktu (WIB)</th>
                  <th className="px-4 py-3 font-medium">Produk</th>
                  <th className="px-4 py-3 font-medium">Tipe</th>
                  <th className="px-4 py-3 font-medium text-right">Perubahan</th>
                  <th className="px-4 py-3 font-medium text-center">Sebelum → Sesudah</th>
                  <th className="px-4 py-3 font-medium text-right">Modal / pcs</th>
                  <th className="px-4 py-3 font-medium">Referensi &amp; Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EEE9]">
                {data.items.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="px-4 py-3 text-[#75625C]">{formatDateTimeWIB(m.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#2D1E1A]">{m.product_name}</div>
                      <div className="font-mono text-[11px] text-[#75625C]">{m.product_sku}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={m.quantity > 0 ? "green" : "orange"}>{MOVEMENT_LABEL[m.type]}</Badge>
                    </td>
                    <td className={`px-4 py-3 text-right font-bold ${m.quantity > 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                    </td>
                    <td className="px-4 py-3 text-center font-mono">
                      {m.before_stock} → {m.after_stock}
                    </td>
                    <td className="px-4 py-3 text-right">{formatRupiah(m.cost_price)}</td>
                    <td className="px-4 py-3 text-[#75625C]">
                      {m.reference_number && <div className="font-mono text-[11px] text-[#8C5647]">{m.reference_number}</div>}
                      <div>{m.notes || "-"}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />
        </div>
      )}

      {/* Modal Catat Stok Masuk */}
      <Modal open={inOpen} onClose={() => setInOpen(false)} title="Catat Stok Masuk (Restock)">
        <form onSubmit={handleStockIn} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Pilih Produk</label>
            <select required value={inProdId} onChange={(e) => setInProdId(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
              <option value="">-- Pilih Produk --</option>
              {data?.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Stok: {p.stock} {p.unit})
                </option>
              ))}
            </select>
            {selectedInProd && (
              <p className="mt-1 text-[11px] text-[#75625C]">
                Stok saat ini: <strong>{selectedInProd.stock}</strong> · Modal saat ini: <strong>{formatRupiah(selectedInProd.cost_price)}</strong>
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium mb-1">Jumlah Masuk</label>
              <input required type="number" min={1} value={inQty} onChange={(e) => setInQty(Math.max(1, parseInt(e.target.value, 10) || 1))} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Modal Baru per pcs</label>
              <CurrencyInput type="number" min={0} value={inCost || ""} onChange={(e) => setInCost(Math.max(0, parseInt(e.target.value, 10) || 0))} placeholder="Opsional" className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            </div>
          <label className={`inline-flex items-center gap-2 text-xs font-medium ${canRecordInExp ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}>
            <input
              type="checkbox"
              checked={willRecordInExp}
              disabled={!canRecordInExp}
              onChange={(e) => setInRecordExp(e.target.checked)}
              className="h-4 w-4 accent-[#8C5647]"
            />
            Catat ke Modal &amp; Pengeluaran (Kulakan)
          </label>
          {willRecordInExp && (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 flex items-center justify-between gap-2">
                <span>
                  Akan tercatat ({inQty} {selectedInProd?.unit ?? "pcs"} × {formatRupiah(effectiveInCost)})
                </span>
                <span className="font-bold">{formatRupiah(previewInTotal)}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select value={inMethod} onChange={(e) => setInMethod(e.target.value as PaymentMethod)} className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs">
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_LABEL[m]}
                    </option>
                  ))}
                </select>
                <input type="text" value={inInvoice} onChange={(e) => setInInvoice(e.target.value)} placeholder="No. Faktur Supplier" className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
              </div>
            </div>
          )}
          {!canRecordInExp && selectedInProd && (
            <p className="text-[11px] text-[#75625C]">
              Isi <strong>Modal Baru per pcs</strong> lebih dari 0 agar otomatis tercatat ke Modal &amp; Pengeluaran.
            </p>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Catatan</label>
            <input type="text" value={inNotes} onChange={(e) => setInNotes(e.target.value)} className="h-9 w-full rounded-lg border border-[#DDD2C9] px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={savingIn}>
              Simpan Stok Masuk
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Stock Opname */}
      <Modal open={adjOpen} onClose={() => setAdjOpen(false)} title="Koreksi Stok Fisik (Stock Opname)">
        <form onSubmit={handleAdjust} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Pilih Produk</label>
            <select
              required
              value={adjProdId}
              onChange={(e) => {
                setAdjProdId(e.target.value);
                const p = data?.products.find((x) => x.id === e.target.value);
                if (p) setAdjActual(p.stock);
              }}
              className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm"
            >
              <option value="">-- Pilih Produk --</option>
              {data?.products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Sistem: {p.stock} {p.unit})
                </option>
              ))}
            </select>
            {selectedAdjProd && <p className="mt-1 text-[11px] text-[#75625C]">Stok sistem saat ini: {selectedAdjProd.stock}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Jumlah Stok Aktual</label>
            <input required type="number" min={0} value={adjActual} onChange={(e) => setAdjActual(Math.max(0, parseInt(e.target.value, 10) || 0))} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Alasan Penyesuaian (Wajib)</label>
            <input required minLength={3} type="text" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Mis. Barang rusak / selisih hitung fisik" className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Catatan Tambahan</label>
            <input type="text" value={adjNotes} onChange={(e) => setAdjNotes(e.target.value)} className="h-9 w-full rounded-lg border border-[#DDD2C9] px-3 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAdjOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={savingAdj}>
              Simpan Koreksi
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function InventoryPage() {
  return (
    <AppShell title="Stok & Mutasi" subtitle="Riwayat pergerakan stok, restock, dan stock opname">
      <PinGate feature="inventory">
        <InventoryContent />
      </PinGate>
    </AppShell>
  );
}
