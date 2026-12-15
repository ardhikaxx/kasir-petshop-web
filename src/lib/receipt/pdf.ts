"use client";

import { jsPDF } from "jspdf";
import type { StoreSettings, Transaction, TransactionItem } from "@/types";
import { buildReceiptLines } from "@/lib/receipt/text";

/**
 * Buat PDF struk thermal ukuran 58mm atau 80mm dengan font Courier / Courier-Bold.
 */
export function generateReceiptPdf(tx: Transaction, items: TransactionItem[], settings: StoreSettings): jsPDF {
  const is80 = settings.paper_size === "80mm";
  const widthMm = is80 ? 80 : 58;
  const lines = buildReceiptLines(tx, items, settings);
  const lineHeight = 3.8;
  const marginX = is80 ? 4 : 3;
  const marginY = 6;
  const heightMm = Math.max(80, marginY * 2 + lines.length * lineHeight + 6);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [widthMm, heightMm],
  });

  doc.setFont("courier", "normal");
  doc.setFontSize(is80 ? 8.5 : 7.5);

  let y = marginY;
  for (const line of lines) {
    doc.setFont("courier", line.bold ? "bold" : "normal");
    doc.text(line.text, marginX, y);
    y += lineHeight;
  }
  return doc;
}

export function downloadReceiptPdf(tx: Transaction, items: TransactionItem[], settings: StoreSettings) {
  const doc = generateReceiptPdf(tx, items, settings);
  doc.save(`struk-${tx.transaction_number}.pdf`);
}
