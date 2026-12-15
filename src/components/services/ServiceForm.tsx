"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type { Category, Service } from "@/types";
import { apiPost, apiPut } from "@/lib/api/client";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";
import CurrencyInput from "@/components/CurrencyInput";

export function ServiceForm({
  mode,
  initial,
  initialCode = "",
  categories,
}: {
  mode: "create" | "edit";
  initial?: Service;
  initialCode?: string;
  categories: Category[];
}) {
  const router = useRouter();
  const [code, setCode] = useState(initial?.code ?? initialCode);
  const [name, setName] = useState(initial?.name ?? "");
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [price, setPrice] = useState(initial?.price ?? 0);
  const [costPrice, setCostPrice] = useState(initial?.cost_price ?? 0);
  const [duration, setDuration] = useState(initial?.estimated_duration ?? 30);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [saving, setSaving] = useState(false);

  const serviceCats = categories.filter((c) => c.type === "service" || c.type === "all");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { category_id: categoryId || null, code, name, price, cost_price: costPrice, estimated_duration: duration, description, is_active: isActive };
      if (mode === "create") {
        await apiPost("/api/services", payload);
        toast.success("Layanan berhasil ditambahkan");
      } else {
        await apiPut(`/api/services/${initial!.id}`, payload);
        toast.success("Layanan berhasil diperbarui");
      }
      router.push("/services");
      router.refresh();
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan layanan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium mb-1">Kode Layanan</label>
          <input required type="text" value={code} onChange={(e) => setCode(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Kategori Layanan</label>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
            <option value="">-- Tanpa Kategori --</option>
            {serviceCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Nama Layanan</label>
        <input required type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mis. Grooming Lengkap Kucing" className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="block text-xs font-medium mb-1">Harga Jual (Rp)</label>
          <CurrencyInput required type="number" min={0} value={price} onChange={(e) => setPrice(Math.max(0, parseInt(e.target.value, 10) || 0))} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">HPP Layanan (Opsional)</label>
          <CurrencyInput type="number" min={0} value={costPrice} onChange={(e) => setCostPrice(Math.max(0, parseInt(e.target.value, 10) || 0))} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium mb-1">Estimasi Durasi (Menit)</label>
          <input type="number" min={0} value={duration} onChange={(e) => setDuration(Math.max(0, parseInt(e.target.value, 10) || 0))} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
        </div>
      </div>

      <div className="rounded-lg bg-[#FAF8F5] px-3.5 py-2.5 text-xs flex justify-between">
        <span className="text-[#75625C]">Keuntungan &amp; Margin Layanan</span>
        <span className="font-bold text-emerald-700">
          {formatRupiah(price - costPrice)} ({formatPercent(marginPercent(price, costPrice))})
        </span>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Deskripsi (Opsional)</label>
        <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm" />
      </div>

      <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
        <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-[#8C5647]" />
        Layanan Aktif
      </label>

      <div className="flex justify-end gap-2 border-t border-[#E6DDD6] pt-4">
        <Button type="button" variant="outline" onClick={() => router.push("/services")}>
          Batal
        </Button>
        <Button type="submit" loading={saving}>
          {mode === "create" ? "Simpan Layanan" : "Perbarui Layanan"}
        </Button>
      </div>
    </form>
  );
}
