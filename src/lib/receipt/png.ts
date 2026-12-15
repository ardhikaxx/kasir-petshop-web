"use client";

import type { StoreSettings, Transaction, TransactionItem } from "@/types";
import { buildReceiptLines } from "@/lib/receipt/text";

/**
 * Render struk ke HTML5 Canvas resolusi 2x (high-DPI) dan unduh sebagai PNG `struk-{nomor-transaksi}.png`.
 */
export function downloadReceiptPng(tx: Transaction, items: TransactionItem[], settings: StoreSettings) {
  const lines = buildReceiptLines(tx, items, settings);
  const is80 = settings.paper_size === "80mm";
  const scale = 2; // High-DPI 2x
  const width = is80 ? 460 : 340;
  const padX = 20;
  const padY = 24;
  const lineH = 20;
  const height = padY * 2 + lines.length * lineH + 10;

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.scale(scale, scale);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#18201C";
  ctx.textBaseline = "top";

  let y = padY;
  for (const l of lines) {
    ctx.font = `${l.bold ? "700" : "400"} 13px "Courier New", Courier, monospace`;
    ctx.fillText(l.text, padX, y);
    y += lineH;
  }

  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = `struk-${tx.transaction_number}.png`;
  a.click();
}
