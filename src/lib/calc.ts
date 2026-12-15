import type { DiscountType, PaymentMethod } from "@/types";
import { roundMoney } from "@/utils/money";

export interface CalcLine {
  unit_price: number;
  quantity: number;
  cost_price: number;
}

export interface CalcInput {
  lines: CalcLine[];
  discount_type: DiscountType;
  discount_value: number;
  tax_enabled: boolean;
  tax_percentage: number;
}

export interface CalcResult {
  subtotal: number;
  discount_amount: number;
  /** Dasar pengenaan pajak = subtotal - diskon */
  tax_base: number;
  tax_percentage: number;
  tax_amount: number;
  grand_total: number;
  total_cost: number;
  gross_profit: number;
}

export class CalcError extends Error {}

/**
 * Perhitungan total transaksi (dipakai identik oleh server dan tampilan keranjang).
 * - Diskon persentase 0-100, diskon nominal tidak boleh melebihi subtotal.
 * - Pajak dihitung dari (subtotal - diskon).
 * - Laba kotor = (grand_total - pajak) - total HPP.
 */
export function calculateTotals(input: CalcInput): CalcResult {
  const subtotal = input.lines.reduce((s, l) => s + roundMoney(l.unit_price * l.quantity), 0);
  const total_cost = input.lines.reduce((s, l) => s + roundMoney(l.cost_price * l.quantity), 0);

  let discount_amount = 0;
  const dv = Number(input.discount_value) || 0;
  if (dv < 0) throw new CalcError("Nilai diskon tidak boleh negatif");
  if (input.discount_type === "percentage") {
    if (dv > 100) throw new CalcError("Diskon persentase maksimal 100%");
    discount_amount = roundMoney((subtotal * dv) / 100);
  } else if (input.discount_type === "fixed") {
    if (dv > subtotal) throw new CalcError("Diskon nominal tidak boleh melebihi subtotal");
    discount_amount = roundMoney(dv);
  }
  discount_amount = Math.min(discount_amount, subtotal);

  const tax_base = subtotal - discount_amount;
  const taxPct = input.tax_enabled ? Number(input.tax_percentage) || 0 : 0;
  if (taxPct < 0 || taxPct > 100) throw new CalcError("Persentase pajak harus 0-100%");
  const tax_amount = roundMoney((tax_base * taxPct) / 100);
  const grand_total = tax_base + tax_amount;

  return {
    subtotal,
    discount_amount,
    tax_base,
    tax_percentage: taxPct,
    tax_amount,
    grand_total,
    total_cost,
    gross_profit: grossProfit({ grand_total, tax_amount, total_cost }),
  };
}

/** Estimasi laba kotor: (grand_total - tax_amount) - total_cost. Pajak bukan pendapatan toko. */
export function grossProfit(t: { grand_total: number; tax_amount: number; total_cost: number }): number {
  return t.grand_total - t.tax_amount - t.total_cost;
}

export interface PaymentResult {
  payment_amount: number;
  change_amount: number;
}

/** Validasi & hitung pembayaran. Non-tunai selalu pas dengan total. */
export function resolvePayment(method: PaymentMethod, grandTotal: number, paid: number): PaymentResult {
  if (method !== "cash") return { payment_amount: grandTotal, change_amount: 0 };
  const amount = roundMoney(paid);
  if (!Number.isFinite(amount) || amount < grandTotal) {
    throw new CalcError("Uang yang diterima kurang dari total tagihan");
  }
  return { payment_amount: amount, change_amount: amount - grandTotal };
}

/** Margin keuntungan (%) terhadap harga jual. */
export function margin(price: number, cost: number): number {
  return price > 0 ? ((price - cost) / price) * 100 : 0;
}

/** HPP per unit dari total modal dan jumlah stok. */
export function unitCostFromTotal(totalCapital: number, quantity: number): number {
  if (quantity <= 0) return 0;
  return roundMoney(totalCapital / quantity);
}
