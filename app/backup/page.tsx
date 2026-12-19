"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Database, Download, FileSpreadsheet, Upload } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { formatDateTimeWIB } from "@/utils/date";
import { confirmDialog, toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { Button } from "@/components/ui/Button";
import { Badge, ErrorState, LoadingSkeleton } from "@/components/ui/States";

interface BackupInfo {
  connected: boolean;
  latency_ms: number;
  project_id: string;
  database_url: string;
  mode: string;
  synced_at: string;
}

interface BackupFile {
  filename: string;
  size: number;
  created_at: string;
}

function parseFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i.exec(header);
  if (!match) return fallback;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function BackupContent() {
  const [info, setInfo] = useState<BackupInfo | null>(null);
  const [files, setFiles] = useState<BackupFile[]>([]);
  const [storage, setStorage] = useState<"local" | "cloud">("local");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [i, l] = await Promise.all([
        apiGet<BackupInfo>("/api/backup/info"),
        apiGet<{ files: BackupFile[]; storage?: "local" | "cloud" }>("/api/backup/list"),
      ]);
      setInfo(i);
      setFiles(l.files);
      if (l.storage) setStorage(l.storage);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat pusat backup");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownload = async (key: string, url: string, fallbackName: string) => {
    setDownloadingKey(key);
    try {
      const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (res.status === 423) {
        window.dispatchEvent(new Event("aurora:pin-changed"));
        toast.error("Sesi PIN berakhir. Silakan buka kunci kembali untuk mengunduh.");
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || `Gagal mengunduh file (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const filename = parseFilename(res.headers.get("content-disposition"), fallbackName);
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1500);
      toast.success(`Berhasil mengunduh ${filename}`);
    } catch (err) {
      toast.error((err as Error).message || "Gagal mengunduh data");
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleCreate = async () => {
    setCreating(true);
    try {
      const res = await apiPost<{ filename: string }>("/api/backup/create");
      toast.success(`Backup ${res.filename} berhasil dibuat`);
      load();
    } catch (e) {
      toast.error((e as Error).message || "Gagal membuat backup");
    } finally {
      setCreating(false);
    }
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ok = await confirmDialog({
      title: "Restore Database dari Backup?",
      text: `File "${file.name}" akan menimpa data aktif saat ini. Sistem akan membuat backup pengaman otomatis terlebih dahulu.`,
      confirmText: "Ya, Restore Sekarang",
      danger: true,
    });
    if (!ok) return;
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await apiPost<{ safety_backup: string; counts: Record<string, number> }>("/api/backup/restore", fd);
      toast.success(`Restore berhasil! (${res.counts.products} produk, ${res.counts.transactions} transaksi)`);
      load();
    } catch (err) {
      toast.error((err as Error).message || "Restore gagal");
    } finally {
      setRestoring(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={6} />;
  if (error || !info) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Info Database */}
      <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 text-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-[#2D1E1A]">
            <Database className="h-4 w-4 text-[#8C5647]" /> Firebase Realtime Database ({info.project_id})
          </div>
          <div className="font-mono text-[#75625C]">{info.database_url}</div>
          <div className="text-[#75625C]">
            Mode: <strong>{info.mode}</strong> · Latensi: <strong>{info.latency_ms} ms</strong> · Sinkronisasi: {formatDateTimeWIB(info.synced_at)} WIB
          </div>
        </div>
        <Button loading={creating} onClick={handleCreate}>
          <ArchiveRestore className="h-4 w-4" /> Buat Backup 1-Klik
        </Button>
      </div>

      {/* Ekspor & Restore */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2D1E1A]">Ekspor Data (JSON &amp; CSV Excel)</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={downloadingKey === "json"}
              onClick={() => handleDownload("json", "/api/backup/export-json", "aurora-vetcare-export.json")}
            >
              <Download className="h-3.5 w-3.5" /> Ekspor JSON Lengkap
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={downloadingKey === "products"}
              onClick={() => handleDownload("products", "/api/backup/export-csv?type=products", "produk.csv")}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Produk
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={downloadingKey === "transactions"}
              onClick={() => handleDownload("transactions", "/api/backup/export-csv?type=transactions", "transaksi.csv")}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Transaksi
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={downloadingKey === "stock_movements"}
              onClick={() => handleDownload("stock_movements", "/api/backup/export-csv?type=stock_movements", "mutasi-stok.csv")}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Mutasi Stok
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={downloadingKey === "capital_expenses"}
              onClick={() => handleDownload("capital_expenses", "/api/backup/export-csv?type=capital_expenses", "modal-pengeluaran.csv")}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Pengeluaran
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#2D1E1A]">Restore Database (Maks. 100MB)</h2>
          <p className="text-xs text-[#75625C]">Unggah file backup JSON. Backup pengaman otomatis dibuat sebelum data ditimpa.</p>
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#8C5647] bg-[#8C5647] px-4 text-xs font-medium text-white hover:bg-[#724438]">
            <Upload className="h-4 w-4" /> {restoring ? "Memulihkan..." : "Pilih File JSON & Restore"}
            <input type="file" accept=".json,application/json" onChange={handleRestore} disabled={restoring} className="hidden" />
          </label>
        </div>
      </div>

      {/* Arsip Backup */}
      <div className="rounded-xl border border-[#E6DDD6] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD6] px-4 py-3">
          <span className="text-sm font-bold">Arsip Backup Server ({files.length})</span>
          <Badge tone={storage === "cloud" ? "blue" : "gray"}>
            {storage === "cloud" ? "Arsip Cloud Firebase (maks. 10 terbaru)" : "Arsip Disk Lokal"}
          </Badge>
        </div>
        {files.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#75625C]">Belum ada file backup tersimpan.</div>
        ) : (
          <div className="divide-y divide-[#F3EEE9]">
            {files.map((f) => (
              <div key={f.filename} className="flex items-center justify-between px-4 py-3 text-xs">
                <div>
                  <div className="font-mono font-semibold text-[#2D1E1A]">{f.filename}</div>
                  <div className="text-[11px] text-[#75625C]">
                    {formatDateTimeWIB(f.created_at)} WIB · {(f.size / 1024).toFixed(1)} KB
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  loading={downloadingKey === f.filename}
                  onClick={() => handleDownload(f.filename, `/api/backup/download/${encodeURIComponent(f.filename)}`, f.filename)}
                >
                  <Download className="h-3.5 w-3.5" /> Unduh
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function BackupPage() {
  return (
    <AppShell title="Backup &amp; Restore" subtitle="Cadangkan, pulihkan, dan ekspor data Firebase Realtime Database">
      <PinGate feature="backup">
        <BackupContent />
      </PinGate>
    </AppShell>
  );
}
