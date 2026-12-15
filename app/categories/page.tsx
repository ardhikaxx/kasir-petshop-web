"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit, Plus, Search, Trash2 } from "lucide-react";
import { CATEGORY_TYPE_LABEL, type Category, type CategoryType, type Paginated } from "@/types";
import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/api/client";
import { confirmDialog, toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Pagination } from "@/components/ui/Pagination";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";

interface CategoryRow extends Category {
  product_count: number;
  service_count: number;
}

function CategoriesContent() {
  const [data, setData] = useState<Paginated<CategoryRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [type, setType] = useState<CategoryType>("product");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const sp = new URLSearchParams({ page: String(page) });
      if (q) sp.set("q", q);
      const res = await apiGet<Paginated<CategoryRow>>(`/api/categories?${sp.toString()}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat kategori");
    } finally {
      setLoading(false);
    }
  }, [page, q]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSlug("");
    setType("product");
    setDescription("");
    setModalOpen(true);
  };

  const openEdit = (c: CategoryRow) => {
    setEditing(c);
    setName(c.name);
    setSlug(c.slug);
    setType(c.type);
    setDescription(c.description ?? "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { name, slug, type, description };
      if (editing) {
        await apiPut(`/api/categories/${editing.id}`, payload);
        toast.success("Kategori diperbarui");
      } else {
        await apiPost("/api/categories", payload);
        toast.success("Kategori ditambahkan");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error((err as Error).message || "Gagal menyimpan kategori");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: CategoryRow) => {
    const ok = await confirmDialog({
      title: `Hapus kategori "${c.name}"?`,
      text: "Produk dan layanan terkait akan tetap aman (kategori diatur menjadi kosong).",
      confirmText: "Hapus",
      danger: true,
    });
    if (!ok) return;
    try {
      await apiDelete(`/api/categories/${c.id}`);
      toast.success("Kategori dihapus");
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
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama atau slug kategori..."
            className="h-9 w-full rounded-lg border border-[#DDD2C9] pl-9 pr-3 text-xs"
          />
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" /> Tambah Kategori
        </Button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error || !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : data.items.length === 0 ? (
        <EmptyState title="Belum ada kategori" description="Tambahkan kategori produk atau layanan jasa." />
      ) : (
        <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#75625C]">
                <tr>
                  <th className="px-4 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">Slug</th>
                  <th className="px-4 py-3 font-medium">Tipe</th>
                  <th className="px-4 py-3 font-medium">Deskripsi</th>
                  <th className="px-4 py-3 font-medium text-center">Produk</th>
                  <th className="px-4 py-3 font-medium text-center">Layanan</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EEE9]">
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="px-4 py-3 font-semibold text-[#2D1E1A]">{c.name}</td>
                    <td className="px-4 py-3 font-mono text-[#75625C]">{c.slug}</td>
                    <td className="px-4 py-3">
                      <Badge tone={c.type === "product" ? "green" : c.type === "service" ? "blue" : "orange"}>
                        {CATEGORY_TYPE_LABEL[c.type]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[#75625C]">{c.description || "-"}</td>
                    <td className="px-4 py-3 text-center font-semibold">{c.product_count}</td>
                    <td className="px-4 py-3 text-center font-semibold">{c.service_count}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openEdit(c)} className="rounded-lg p-1.5 text-[#8C5647] hover:bg-[#FAF8F5] cursor-pointer">
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDelete(c)} className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Kategori" : "Tambah Kategori"}>
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Nama Kategori</label>
            <input required type="text" value={name} onChange={(e) => setName(e.target.value)} className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Slug (Kosongkan untuk generate otomatis)</label>
            <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="mis. makanan-kucing" className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 font-mono text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tipe Kategori</label>
            <select value={type} onChange={(e) => setType(e.target.value as CategoryType)} className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-white px-3 text-sm">
              <option value="product">Produk Fisik</option>
              <option value="service">Layanan Jasa</option>
              <option value="all">Keduanya</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deskripsi (Opsional)</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              Simpan
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <AppShell title="Manajemen Kategori" subtitle="Kategori untuk produk fisik dan layanan jasa">
      <PinGate feature="categories">
        <CategoriesContent />
      </PinGate>
    </AppShell>
  );
}
