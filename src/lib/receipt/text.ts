import type { PaperSize, StoreSettings, Transaction, TransactionItem } from "@/types";
import { PAYMENT_LABEL } from "@/types";
import { formatNumber, formatRupiah } from "@/utils/money";
import { wibParts } from "@/utils/date";

export interface ReceiptLine {
  text: string;
  bold?: boolean;
  /** tinggi/lebar ganda (hanya untuk ESC/POS & render gambar) */
  large?: boolean;
}

export const RECEIPT_WIDTH: Record<PaperSize, number> = { "58mm": 32, "80mm": 48 };

const pad2 = (n: number) => String(n).padStart(2, "0");

export function wrapText(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (word.length > width) {
        if (line) out.push(line);
        let w = word;
        while (w.length > width) {
          out.push(w.slice(0, width));
          w = w.slice(width);
        }
        line = w;
        continue;
      }
      if (!line) line = word;
      else if (line.length + 1 + word.length <= width) line += ` ${word}`;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out.length ? out : [""];
}

export const center = (t: string, w: number) => {
  const s = t.length > w ? t.slice(0, w) : t;
  return " ".repeat(Math.floor((w - s.length) / 2)) + s;
};

export const leftRight = (l: string, r: string, w: number) => {
  const space = w - l.length - r.length;
  if (space >= 1) return l + " ".repeat(space) + r;
  return l.slice(0, Math.max(0, w - r.length - 1)) + " " + r;
};

export function receiptDateTime(iso: string): string {
  const p = wibParts(iso);
  return `${pad2(p.day)}/${pad2(p.month)}/${p.year} ${pad2(p.hour)}:${pad2(p.minute)} WIB`;
}

/** Susun baris struk monospace. Lebar 32 karakter (58mm) atau 48 karakter (80mm). */
export function buildReceiptLines(tx: Transaction, items: TransactionItem[], settings: StoreSettings): ReceiptLine[] {
  const W = RECEIPT_WIDTH[settings.paper_size] ?? 32;
  const L: ReceiptLine[] = [];
  const add = (text = "", o: Partial<ReceiptLine> = {}) => L.push({ text, ...o });
  const hr = (c = "-") => add(c.repeat(W));
  const money = (n: number) => formatRupiah(n, settings.currency || "Rp");

  for (const l of wrapText(settings.store_name.toUpperCase(), W)) add(center(l, W), { bold: true, large: false });
  if (settings.store_address) for (const l of wrapText(settings.store_address, W)) add(center(l, W));
  if (settings.store_phone) add(center(`Telp: ${settings.store_phone}`, W));
  hr("=");
  add(leftRight("No", tx.transaction_number, W));
  add(leftRight("Tanggal", receiptDateTime(tx.transaction_date), W).slice(0, W + 8));
  add(leftRight("Kasir", (tx.cashier_name && tx.cashier_name !== "Kasir Web" ? tx.cashier_name : "Kasir Aurora"), W));
  if (tx.customer_name) add(leftRight("Pelanggan", tx.customer_name.slice(0, W - 12), W));
  if (tx.pet_name || tx.pet_type) {
    const pet = [tx.pet_name, tx.pet_type ? `(${tx.pet_type})` : ""].filter(Boolean).join(" ");
    add(leftRight("Hewan", pet.slice(0, W - 8), W));
  }
  hr();

  for (const it of items) {
    const name = it.item_type === "service" ? `[Jasa] ${it.item_name}` : it.item_name;
    for (const l of wrapText(name, W)) add(l);
    add(leftRight(`  ${it.quantity} x ${formatNumber(it.unit_price)}`, formatNumber(it.subtotal), W));
  }
  hr();

  add(leftRight("Subtotal", money(tx.subtotal), W));
  if (tx.discount_amount > 0) {
    const label = tx.discount_type === "percentage" ? `Diskon (${tx.discount_value}%)` : "Diskon";
    add(leftRight(label, `-${money(tx.discount_amount)}`, W));
  }
  if (tx.tax_amount > 0) add(leftRight(`Pajak (${tx.tax_percentage}%)`, money(tx.tax_amount), W));
  hr("=");
  add(leftRight("TOTAL", money(tx.grand_total), W), { bold: true, large: true });
  hr("=");
  add(leftRight("Metode", PAYMENT_LABEL[tx.payment_method], W));
  if (tx.payment_method === "cash") {
    add(leftRight("Diterima", money(tx.payment_amount), W));
    add(leftRight("Kembali", money(tx.change_amount), W));
  }
  if (tx.payment_notes) for (const l of wrapText(`Ket: ${tx.payment_notes}`, W)) add(l);
  if (tx.notes && tx.status === "completed") for (const l of wrapText(`Catatan: ${tx.notes}`, W)) add(l);
  hr();
  if (settings.receipt_footer) {
    for (const l of wrapText(settings.receipt_footer, W)) add(center(l, W));
    add();
  }
  add(center(tx.status === "cancelled" ? "*** DIBATALKAN ***" : "*** LUNAS ***", W), { bold: true });
  return L;
}

export function buildReceiptText(tx: Transaction, items: TransactionItem[], settings: StoreSettings): string {
  return buildReceiptLines(tx, items, settings)
    .map((l) => l.text)
    .join("\n");
}
