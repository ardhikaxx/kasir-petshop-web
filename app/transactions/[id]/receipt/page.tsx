"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { StoreSettings, Transaction, TransactionItem } from "@/types";
import { apiGet } from "@/lib/api/client";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { ReceiptPreview } from "@/components/common/ReceiptPreview";

export default function TransactionReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ transaction: Transaction; items: TransactionItem[]; settings: StoreSettings } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<{ transaction: Transaction; items: TransactionItem[]; settings: StoreSettings }>(`/api/transactions/${id}`)
      .then(setData)
      .catch((e) => setError((e as Error).message || "Gagal memuat struk"));
  }, [id]);

  return (
    <AppShell
      title="Struk Transaksi"
      actions={
        <Link href={`/transactions/${id}`}>
          <Button size="sm" variant="outline">
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke Detail
          </Button>
        </Link>
      }
    >
      {error ? (
        <ErrorState message={error} />
      ) : !data ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="mx-auto max-w-xl rounded-xl border border-[#E6DDD6] bg-white p-5">
          <ReceiptPreview transaction={data.transaction} items={data.items} settings={data.settings} />
        </div>
      )}
    </AppShell>
  );
}
