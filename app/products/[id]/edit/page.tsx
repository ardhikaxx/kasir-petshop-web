"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { Category, Product, ProductInitialCapitalStatus } from "@/types";
import { apiGet } from "@/lib/api/client";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { ProductForm } from "@/components/products/ProductForm";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

function EditProductContent() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{
    product: Product;
    categories: Category[];
    initial_capital: ProductInitialCapitalStatus;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<{ product: Product; categories: Category[]; initial_capital: ProductInitialCapitalStatus }>(`/api/products/${id}`)
      .then(setData)
      .catch((e) => setError((e as Error).message || "Produk tidak ditemukan"));
  }, [id]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingSkeleton rows={5} />;
  return (
    <ProductForm
      mode="edit"
      initial={data.product}
      categories={data.categories}
      initialCapitalStatus={data.initial_capital}
      onInitialCapitalUpdated={(initial_capital) => setData((prev) => (prev ? { ...prev, initial_capital } : prev))}
    />
  );
}

export default function EditProductPage() {
  return (
    <AppShell title="Edit Produk" subtitle="Perbarui informasi produk &amp; stok">
      <PinGate feature="products">
        <EditProductContent />
      </PinGate>
    </AppShell>
  );
}
