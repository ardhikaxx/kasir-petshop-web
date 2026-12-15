"use client";

import React, { useEffect, useState } from "react";
import type { Category } from "@/types";
import { apiGet } from "@/lib/api/client";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { ProductForm } from "@/components/products/ProductForm";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

function NewProductContent() {
  const [init, setInit] = useState<{ sku: string; categories: Category[]; default_min_stock: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<{ sku: string; categories: Category[]; default_min_stock: number }>("/api/products/generate-sku")
      .then(setInit)
      .catch((e) => setError((e as Error).message || "Gagal memuat form"));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!init) return <LoadingSkeleton rows={5} />;
  return <ProductForm mode="create" initialSku={init.sku} defaultMinStock={init.default_min_stock} categories={init.categories} />;
}

export default function NewProductPage() {
  return (
    <AppShell title="Tambah Produk Baru" subtitle="Buat SKU, harga jual, HPP, dan stok awal">
      <PinGate feature="products">
        <NewProductContent />
      </PinGate>
    </AppShell>
  );
}
