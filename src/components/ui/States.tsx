"use client";

import React from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { Button } from "./Button";

export function LoadingSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-xl border border-[#E6DDD6] bg-white p-5">
      <div className="h-5 w-44 animate-pulse rounded bg-[#EAE1DA]" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 w-full animate-pulse rounded-lg bg-[#F3EEE9]" />
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-[#E6DDD6] bg-white px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF8F5] text-[#B58476]">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#2D1E1A]">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs text-[#75625C]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/60 px-6 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-red-600" />
      <p className="mt-2 text-sm font-medium text-red-900">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Coba Lagi
        </Button>
      )}
    </div>
  );
}

type BadgeTone = "green" | "yellow" | "red" | "blue" | "gray" | "orange";
const TONES: Record<BadgeTone, string> = {
  green: "bg-emerald-50 text-emerald-800 border-emerald-200",
  yellow: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-red-800 border-red-200",
  blue: "bg-sky-50 text-sky-800 border-sky-200",
  gray: "bg-stone-100 text-stone-700 border-stone-200",
  orange: "bg-[#FDF3E7] text-[#9A5B13] border-[#F4D5AE]",
};

export function Badge({ tone = "gray", children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${TONES[tone]}`}>{children}</span>;
}
