"use client";

import React, { useState } from "react";
import { Copy, FileDown, ImageDown, Printer } from "lucide-react";
import type { StoreSettings, Transaction, TransactionItem } from "@/types";
import { buildReceiptLines, buildReceiptText } from "@/lib/receipt/text";
import { buildEscPos } from "@/lib/receipt/escpos";
import { downloadReceiptPdf } from "@/lib/receipt/pdf";
import { downloadReceiptPng } from "@/lib/receipt/png";
import { printWindowsRaw } from "@/lib/print/windows-raw";
import { apiPost } from "@/lib/api/client";
import { printReceiptArea } from "@/lib/print/browser-print";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/Button";

interface ReceiptPreviewProps {
  transaction: Transaction;
  items: TransactionItem[];
  settings: StoreSettings;
}

export function ReceiptPreview({ transaction, items, settings }: ReceiptPreviewProps) {
  const [printing, setPrinting] = useState(false);
  const lines = buildReceiptLines(transaction, items, settings);
  const is80 = settings.paper_size === "80mm";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptText(transaction, items, settings));
      toast.success("Teks struk disalin ke clipboard");
    } catch {
      toast.error("Gagal menyalin teks struk");
    }
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      if (settings.printer_mode === "network") {
        await apiPost("/api/print/network", { transaction_id: transaction.id });
        toast.success("Struk dikirim ke printer jaringan");
        return;
      }
      if (settings.printer_mode === "windows_raw") {
        if (!settings.printer_name) {
          toast.info("Printer Windows belum dipilih, menggunakan Browser Print");
          printReceiptArea();
          return;
        }
        const bytes = buildEscPos(lines, {
          autoCut: settings.auto_cut,
          cashDrawer: settings.cash_drawer && transaction.payment_method === "cash",
        });
        await printWindowsRaw(settings.printer_name, bytes);
        toast.success("Struk dikirim ke printer Windows RAW");
        return;
      }
      printReceiptArea();
    } catch (e) {
      toast.error((e as Error).message || "Gagal mencetak, mencoba Browser Print");
      printReceiptArea();
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" loading={printing} onClick={handlePrint}>
          <Printer className="h-3.5 w-3.5" /> Cetak Struk ({settings.paper_size})
        </Button>
        <Button size="sm" variant="outline" onClick={handleCopy}>
          <Copy className="h-3.5 w-3.5" /> Salin Teks
        </Button>
        <Button size="sm" variant="outline" onClick={() => downloadReceiptPdf(transaction, items, settings)}>
          <FileDown className="h-3.5 w-3.5" /> Download PDF
        </Button>
        <Button size="sm" variant="outline" onClick={() => downloadReceiptPng(transaction, items, settings)}>
          <ImageDown className="h-3.5 w-3.5" /> Download PNG
        </Button>
      </div>

      <div className="flex justify-center rounded-xl border border-[#E6DDD6] bg-[#FAF8F5] p-4 overflow-x-auto">
        <div
          className={`receipt-print-area rounded border border-[#E6DDD6] bg-white p-4 font-mono text-[11px] leading-[1.45] text-[#18201C] shadow-xs ${
            is80 ? "w-[80mm] min-w-[300px]" : "w-[58mm] min-w-[230px]"
          }`}
        >
          <div className="mb-2 flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={settings.store_logo_url || "/logo.png"} alt="Logo" className="max-h-12 object-contain" />
          </div>
          <pre className="whitespace-pre font-mono">
            {lines.map((l, i) => (
              <div key={i} className={l.bold ? "font-bold" : ""}>
                {l.text || " "}
              </div>
            ))}
          </pre>
        </div>
      </div>
    </div>
  );
}
