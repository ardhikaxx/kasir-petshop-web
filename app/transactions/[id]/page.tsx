"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Ban } from "lucide-react";
import { PAYMENT_LABEL, type StoreSettings, type Transaction, type TransactionItem } from "@/types";
import { apiGet, apiPost } from "@/lib/api/client";
import { formatDateTimeWIB } from "@/utils/date";
import { formatPercent, formatRupiah, marginPercent } from "@/utils/money";
import { grossProfit } from "@/lib/calc";
import { toast } from "@/lib/toast";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Badge, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { ReceiptPreview } from "@/components/common/ReceiptPreview";

export default function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ transaction: Transaction; items: TransactionItem[]; settings: StoreSettings } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [voiding, setVoiding] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiGet<{ transaction: Transaction; items: TransactionItem[]; settings: StoreSettings }>(`/api/transactions/${id}`);
      setData(res);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Transaksi tidak ditemukan");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoiding(true);
    try {
      await apiPost(`/api/transactions/${id}/cancel`, { reason });
      toast.success("Transaksi berhasil dibatalkan dan stok dikembalikan");
      setVoidOpen(false);
      setReason("");
      load();
    } catch (err) {
      toast.error((err as Error).message || "Gagal membatalkan transaksi");
    } finally {
      setVoiding(false);
    }
  };

  return (
    <AppShell
      title={data ? `Detail ${data.transaction.transaction_number}` : "Detail Transaksi"}
      actions={
        <Link href="/transactions">
          <Button size="sm" variant="outline">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali
          </Button>
        </Link>
      }
    >
      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error || !data ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD6] pb-3">
                <div>
                  <div className="font-mono text-base font-bold text-[#8C5647]">{data.transaction.transaction_number}</div>
                  <div className="text-xs text-[#75625C]">{formatDateTimeWIB(data.transaction.transaction_date)} WIB</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={data.transaction.status === "completed" ? "green" : "red"}>
                    {data.transaction.status === "completed" ? "Selesai" : "Dibatalkan"}
                  </Badge>
                  {data.transaction.status === "completed" && (
                    <Button size="sm" variant="danger" onClick={() => setVoidOpen(true)}>
                      <Ban className="h-3.5 w-3.5" /> Batalkan Transaksi
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <div className="text-[#75625C]">Pelanggan</div>
                  <div className="font-semibold">{data.transaction.customer_name || "-"}</div>
                </div>
                <div>
                  <div className="text-[#75625C]">Hewan</div>
                  <div className="font-semibold">
                    {data.transaction.pet_name ? `${data.transaction.pet_name} (${data.transaction.pet_type || "-"})` : "-"}
                  </div>
                </div>
                <div>
                  <div className="text-[#75625C]">Metode Bayar</div>
                  <div className="font-semibold">{PAYMENT_LABEL[data.transaction.payment_method]}</div>
                </div>
              </div>

              {data.transaction.notes && (
                <div className="rounded-lg bg-[#FAF8F5] p-3 text-xs text-[#2D1E1A] whitespace-pre-line">
                  <strong>Catatan:</strong> {data.transaction.notes}
                </div>
              )}

              <div className="overflow-x-auto border-t border-[#E6DDD6] pt-3">
                <table className="w-full text-left text-xs">
                  <thead className="text-[#75625C]">
                    <tr>
                      <th className="py-2 font-medium">Item</th>
                      <th className="py-2 font-medium text-right">Harga</th>
                      <th className="py-2 font-medium text-center">Qty</th>
                      <th className="py-2 font-medium text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EEE9]">
                    {data.items.map((it) => (
                      <tr key={it.id}>
                        <td className="py-2">
                          <div className="font-semibold">
                            {it.item_type === "service" && <span className="mr-1 text-sky-700">[Jasa]</span>}
                            {it.item_name}
                          </div>
                          <div className="font-mono text-[11px] text-[#75625C]">{it.sku}</div>
                        </td>
                        <td className="py-2 text-right">{formatRupiah(it.unit_price)}</td>
                        <td className="py-2 text-center">{it.quantity}</td>
                        <td className="py-2 text-right font-semibold">{formatRupiah(it.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-[#E6DDD6] pt-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#75625C]">Subtotal</span>
                  <span>{formatRupiah(data.transaction.subtotal)}</span>
                </div>
                {data.transaction.discount_amount > 0 && (
                  <div className="flex justify-between text-[#9A5B13]">
                    <span>Diskon</span>
                    <span>-{formatRupiah(data.transaction.discount_amount)}</span>
                  </div>
                )}
                {data.transaction.tax_amount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#75625C]">Pajak ({data.transaction.tax_percentage}%)</span>
                    <span>{formatRupiah(data.transaction.tax_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1 border-t border-[#F3EEE9]">
                  <span>Grand Total</span>
                  <span className="text-[#8C5647]">{formatRupiah(data.transaction.grand_total)}</span>
                </div>
                <div className="flex justify-between text-[#75625C]">
                  <span>Uang Diterima / Kembalian</span>
                  <span>
                    {formatRupiah(data.transaction.payment_amount)} / {formatRupiah(data.transaction.change_amount)}
                  </span>
                </div>
                <div className="flex justify-between text-[#75625C] pt-1 border-t border-[#F3EEE9]">
                  <span>Total HPP</span>
                  <span>{formatRupiah(data.transaction.total_cost)}</span>
                </div>
                <div className="flex justify-between font-semibold text-emerald-700">
                  <span>Estimasi Keuntungan &amp; Margin</span>
                  <span>
                    {formatRupiah(grossProfit(data.transaction))} (
                    {formatPercent(marginPercent(data.transaction.grand_total - data.transaction.tax_amount, data.transaction.total_cost))})
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-[#E6DDD6] bg-white p-5">
              <h2 className="text-sm font-bold text-[#2D1E1A] mb-3">Preview Struk Thermal</h2>
              <ReceiptPreview transaction={data.transaction} items={data.items} settings={data.settings} />
            </div>
          </div>
        </div>
      )}

      <Modal open={voidOpen} onClose={() => setVoidOpen(false)} title="Batalkan Transaksi (Void)">
        <form onSubmit={handleVoid} className="space-y-3">
          <p className="text-xs text-[#75625C]">
            Stok produk fisik pada transaksi ini akan dikembalikan secara otomatis. Tindakan ini tidak dapat dibatalkan.
          </p>
          <div>
            <label className="block text-xs font-medium mb-1">Alasan Pembatalan (Wajib)</label>
            <textarea
              required
              minLength={3}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Mis. Salah input item / pelanggan membatalkan pesanan"
              className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setVoidOpen(false)}>
              Tutup
            </Button>
            <Button type="submit" variant="danger" loading={voiding}>
              Konfirmasi Batalkan
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
