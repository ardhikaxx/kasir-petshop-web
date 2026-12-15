"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { Category, Service } from "@/types";
import { apiGet } from "@/lib/api/client";
import { AppShell } from "@/components/layout/AppShell";
import { PinGate } from "@/components/common/PinGate";
import { ServiceForm } from "@/components/services/ServiceForm";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

function EditServiceContent() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ service: Service; categories: Category[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<{ service: Service; categories: Category[] }>(`/api/services/${id}`)
      .then(setData)
      .catch((e) => setError((e as Error).message || "Layanan tidak ditemukan"));
  }, [id]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingSkeleton rows={4} />;
  return <ServiceForm mode="edit" initial={data.service} categories={data.categories} />;
}

export default function EditServicePage() {
  return (
    <AppShell title="Edit Layanan Jasa" subtitle="Perbarui harga dan detail layanan">
      <PinGate feature="services">
        <EditServiceContent />
      </PinGate>
    </AppShell>
  );
}
