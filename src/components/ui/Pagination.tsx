"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, onChange }: PaginationProps) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DDD6] px-4 py-3 text-xs text-[#75625C]">
      <span>
        Halaman <strong className="text-[#2D1E1A]">{page}</strong> dari <strong className="text-[#2D1E1A]">{totalPages}</strong> ({total} data)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-[#2D1E1A] hover:bg-[#FAF8F5] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Sebelumnya
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-[#2D1E1A] hover:bg-[#FAF8F5] disabled:opacity-40"
        >
          Berikutnya <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
