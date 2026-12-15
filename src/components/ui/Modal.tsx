"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}

export function Modal({ open, onClose, title, subtitle, maxWidth = "max-w-lg", children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className={`w-full ${maxWidth} rounded-xl border border-[#E6DDD6] bg-white shadow-lg max-h-[90vh] flex flex-col`}>
        <div className="flex items-start justify-between border-b border-[#E6DDD6] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#2D1E1A]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#75625C]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#75625C] hover:bg-[#FAF8F5] hover:text-[#2D1E1A]"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
