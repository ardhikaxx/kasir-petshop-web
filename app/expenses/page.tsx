"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Edit, Plus, Search, Trash2 } from "lucide-react";
import { EXPENSE_CATEGORIES, EXPENSE_LABEL, PAYMENT_LABEL, PAYMENT_METHODS, type CapitalExpense, type ExpenseCategory, type Paginated, type PaymentMethod } from "@/types";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api/client";
import { formatDateTimeWIB, todayKey, wibDateKey } from "@/utils/date";
import { formatRupiah } from "@/utils/money";
import { confirmDialog, toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import CurrencyInput from "@/components/CurrencyInput";

interface ExpensesRes extends Paginated<CapitalExpense> {
  summary: { total: number; operasional_lainnya: number; kulakan: number; modal_awal: number };
}

function ExpensesContent() {
  const [data, setData] = useState<ExpensesRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<ExpenseCategory | "">("");
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CapitalExpense | null>(null);
  const [fDate, setFDate] = useState(todayKey());
  const [fCat, setFCat] = useState<ExpenseCategory>("operasional");
  const [fTitle, setFTitle] = useState("");
  const [fAmount, setFAmount] = useState("");
  const [fMethod, setFMethod] = useState<PaymentMethod>("cash");
  const [fNotes, setFNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const buildParams = useCallback(() => {
    const sp = new URLSearchParams({ page: String(page) });
    if (q) sp.set("q", q);
    if (category) sp.set("category", category);
    if (method) sp.set("payment_method", method);
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    return sp.toString();
  }, [page, q, category, method, from, to]);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<ExpensesRes>(`/api/expenses?${buildParams()}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat pengeluaran");
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFDate(todayKey());
    setFCat("operasional");
    setFTitle("");
    setFAmount("");
    setFMethod("cash");
    setFNotes("");
    setModalOpen(true);
  };

  const openEdit = (ex: CapitalExpense) => {
    setEditing(ex);
    setFDate(wibDateKey(ex.expense_date));
    setFCat(ex.category);
    setFTitle(ex.title);
    setFAmount(String(ex.amount));
    setFMethod(ex.payment_method);
    setFNotes(ex.notes ?? "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { expense_date: fDate, category: fCat, title: fTitle, amount: parseInt(fAmount, 10) || 0, payment_method: fMethod, notes: fNotes };
      if (editing) {
        await apiPut(`/api/expenses/${editing.id}`, payload);
        toast.success("Pengeluaran diperbarui");
      } else {
        await apiPost("/api/expenses", payload);
        toast.success("Pengeluaran dicatat");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ex: CapitalExpense) => {
    const ok = await confirmDialog({ title: `Hapus "${ex.title}"?`, text: "Catatan pengeluaran ini akan dihapus.", confirmText: "Hapus", danger: true });
    if (!ok) return;
    try {
      await apiDelete(`/api/expenses/${ex.id}`);
      toast.success("Pengeluaran dihapus");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      {data && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
            <div className="text-xs text-[#75625C]">Total Modal Keluar</div>
            <div className="mt-1 text-xl font-bold text-[#2D1E1A]">{formatRupiah(data.summary.total)}</div>
          </div>
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
            <div className="text-xs text-[#75625C]">Operasional &amp; Lainnya (Beban Laba)</div>
            <div className="mt-1 text-xl font-bold text-[#9A5B13]">{formatRupiah(data.summary.operasional_lainnya)}</div>
          </div>
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
            <div className="text-xs text-[#75625C]">Modal Belanja Stok (Kulakan)</div>
            <div className="mt-1 text-xl font-bold text-[#8C5647]">{formatRupiah(data.summary.kulakan)}</div>
          </div>
          <div className="rounded-xl border border-[#E6DDD6] bg-white p-4">
            <div className="text-xs text-[#75625C]">Modal Awal &amp; Investasi</div>
            <div className="mt-1 text-xl font-bold text-[#2D1E1A]">{formatRupiah(data.summary.modal_awal)}</div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#E6DDD6] bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75625C]" />
            <input type="text" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Cari judul atau catatan..." className="h-9 w-full rounded-lg border border-[#DDD2C9] pl-9 pr-3 text-xs" />
          </div>
          <select value={category} onChange={(e) => { setCategory(e.target.value as ExpenseCategory | ""); setPage(1); }} className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs">
            <option value="">Semua Kategori</option>
            {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{EXPENSE_LABEL[c]}</option>)}
          </select>
          <select value={method} onChange={(e) => { setMethod(e.target.value as PaymentMethod | ""); setPage(1); }} className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs">
            <option value="">Semua Metode</option>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
          </select>
          <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
          <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="h-9 rounded-lg border border-[#DDD2C9] px-2.5 text-xs" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { const t = todayKey(); setFrom(t); setTo(t); setPage(1); }}>Hari Ini</Button>
            <Button size="sm" variant="outline" onClick={() => { setQ(""); setCategory(""); setMethod(""); setFrom(""); setTo(""); setPage(1); }}>Reset</Button>
          </div>
          <div className="flex gap-2">
            <a href={`/api/expenses/export?${buildParams()}`}>
              <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Ekspor CSV</Button>
            </a>
            <Button size="sm" onClick={openCreate}><Plus className="h-3.5 w-3.5" /> Tambah Pengeluaran</Button>
          </div>
        </div>
      </div>

      {loading ? <LoadingSkeleton rows={6} /> : error || !data ? <ErrorState message={error} onRetry={load} /> : data.items.length === 0 ? (
        <EmptyState title="Belum ada pengeluaran" description="Catat pengeluaran operasional, kulakan, atau modal awal di sini." />
      ) : (
        <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#75625C]">
                <tr>
                  <th className="px-4 py-3 font-medium">Tanggal (WIB)</th>
                  <th className="px-4 py-3 font-medium">Judul</th>
                  <th className="px-4 py-3 font-medium">Kategori</th>
                  <th className="px-4 py-3 font-medium">Metode</th>
                  <th className="px-4 py-3 font-medium text-right">Nominal</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EEE9]">
                {data.items.map((ex) => (
                  <tr key={ex.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="px-4 py-3 text-[#75625C]">{formatDateTimeWIB(ex.expense_date)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#2D1E1A]">{ex.title}</div>
                      {ex.notes && <div className="text-[11px] text-[#75625C]">{ex.notes}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={ex.category === "kulakan" ? "green" : ex.category === "modal_awal" ? "blue" : "orange"}>
                        {EXPENSE_LABEL[ex.category]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">{PAYMENT_LABEL[ex.payment_method]}</td>
                    <td className="px-4 py-3 text-right font-bold">{formatRupiah(ex.amount)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openEdit(ex)} className="rounded-lg p-1.5 text-[#8C5647] hover:bg-[#FAF8F5] cursor-pointer"><Edit className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => handleDelete(ex)} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Pengeluaran" : "Tambah Pengeluaran"}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal</label>
              <input required type="date" value={fDate} onChange={(e) => setFDate(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Kategori</label>
              <select value={fCat} onChange={(e) => setFCat(e.target.value as ExpenseCategory)} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{EXPENSE_LABEL[c]}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Judul</label>
            <input required type="text" value={fTitle} onChange={(e) => setFTitle(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Nominal (Rp)</label>
              <CurrencyInput required type="number" min={1} value={fAmount} onChange={(e) => setFAmount(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Metode</label>
              <select value={fMethod} onChange={(e) => setFMethod(e.target.value as PaymentMethod)} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_LABEL[m]}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Catatan</label>
            <textarea rows={2} value={fNotes} onChange={(e) => setFNotes(e.target.value)} className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button type="submit" loading={saving}>Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function ExpensesPage() {
  return (
    <AppShell title="Modal &amp; Pengeluaran" subtitle="Pencatatan operasional, kulakan, dan modal awal">
      <PinGate feature="expenses">
        <ExpensesContent />
      </PinGate>
    </AppShell>
  );
}
