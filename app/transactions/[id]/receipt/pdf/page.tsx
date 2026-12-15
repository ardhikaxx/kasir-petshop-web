"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileDown } from "lucide-react";
import type { StoreSettings, Transaction, TransactionItem } from "@/types";
import { apiGet } from "@/lib/api/client";
import { downloadReceiptPdf } from "@/lib/receipt/pdf";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

export default function TransactionReceiptPdfPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ transaction: Transaction; items: TransactionItem[]; settings: StoreSettings } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<{ transaction: Transaction; items: TransactionItem[]; settings: StoreSettings }>(`/api/transactions/${id}`)
      .then((res) => {
        setData(res);
        downloadReceiptPdf(res.transaction, res.items, res.settings);
      })
      .catch((e) => setError((e as Error).message || "Gagal membuat PDF struk"));
  }, [id]);

  return (
    <AppShell
      title="Unduh PDF Struk"
      actions={
        <Link href={`/transactions/${id}`}>
          <Button size="sm" variant="outline">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali
          </Button>
        </Link>
      }
    >
      {error ? (
        <ErrorState message={error} />
      ) : !data ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <div className="mx-auto max-w-md rounded-xl border border-[#E6DDD6] bg-white p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-[#2D1E1A]">PDF Struk {data.transaction.transaction_number} siap diunduh.</p>
          <Button onClick={() => downloadReceiptPdf(data.transaction, data.items, data.settings)}>
            <FileDown className="h-4 w-4" /> Unduh Ulang PDF
          </Button>
        </div>
      )}
    </AppShell>
  );
}
