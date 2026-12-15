"use client";

import React, { useEffect, useState } from "react";
import type { Category } from "@/types";
import { apiGet } from "@/lib/api/client";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { ServiceForm } from "@/components/services/ServiceForm";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

function NewServiceContent() {
  const [init, setInit] = useState<{ code: string; categories: Category[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<{ code: string; categories: Category[] }>("/api/services/next-code")
      .then(setInit)
      .catch((e) => setError((e as Error).message || "Gagal memuat form"));
  }, []);

  if (error) return <ErrorState message={error} />;
  if (!init) return <LoadingSkeleton rows={4} />;
  return <ServiceForm mode="create" initialCode={init.code} categories={init.categories} />;
}

export default function NewServicePage() {
  return (
    <AppShell title="Tambah Layanan Jasa" subtitle="Buat layanan baru untuk kasir POS">
      <PinGate feature="services">
        <NewServiceContent />
      </PinGate>
    </AppShell>
  );
}
