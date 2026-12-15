import type { CapitalExpense, ExpenseCategory, PaymentMethod, Transaction, TransactionItem } from "@/types";
import { PAYMENT_METHODS } from "@/types";
import { enumerateDays, wibDateKey } from "@/utils/date";
import { grossProfit } from "@/lib/calc";

export interface PaymentBreakdown {
  method: PaymentMethod;
  count: number;
  amount: number;
  percentage: number;
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD (WIB)
  omzet: number;
  gross_profit: number;
  cost: number;
  count: number;
}

export interface PeriodSummary {
  transaction_count: number;
  omzet: number; // total grand_total transaksi completed
  tax_total: number;
  discount_total: number;
  total_cost: number;
  gross_profit: number; // Σ((grand_total - tax) - total_cost)
  expenses_by_category: Record<ExpenseCategory, number>;
  capital_out: number; // semua kategori pengeluaran
  operating_expense: number; // operasional + lainnya (mengurangi laba)
  net_profit: number; // gross_profit - operating_expense
  payments: PaymentBreakdown[];
  daily: DailyPoint[];
  peak_day: DailyPoint | null;
  avg_daily_omzet: number;
  active_days: number;
}

export const isCounted = (t: Pick<Transaction, "status">) => t.status === "completed";

export function sumExpenses(expenses: CapitalExpense[]): Record<ExpenseCategory, number> {
  const out: Record<ExpenseCategory, number> = { operasional: 0, kulakan: 0, modal_awal: 0, lainnya: 0 };
  for (const e of expenses) {
    if (e.category in out) out[e.category] += e.amount;
  }
  return out;
}

/**
 * Ringkasan periode. Aturan:
 * - Transaksi cancelled TIDAK dihitung.
 * - Kulakan & modal awal = modal keluar, tidak mengurangi laba bersih (HPP sudah dihitung saat terjual).
 * - Hanya operasional & lainnya yang mengurangi laba kotor menjadi laba bersih.
 */
export function buildPeriodSummary(
  transactions: Transaction[],
  expenses: CapitalExpense[],
  fromKey?: string,
  toKey?: string,
): PeriodSummary {
  const valid = transactions.filter(isCounted);
  const byMethod = new Map<PaymentMethod, { count: number; amount: number }>();
  PAYMENT_METHODS.forEach((m) => byMethod.set(m, { count: 0, amount: 0 }));
  const dailyMap = new Map<string, DailyPoint>();

  let omzet = 0,
    tax_total = 0,
    discount_total = 0,
    total_cost = 0,
    gross = 0;

  for (const t of valid) {
    omzet += t.grand_total;
    tax_total += t.tax_amount;
    discount_total += t.discount_amount;
    total_cost += t.total_cost;
    const gp = grossProfit(t);
    gross += gp;
    const pm = byMethod.get(t.payment_method);
    if (pm) {
      pm.count += 1;
      pm.amount += t.grand_total;
    }
    const key = wibDateKey(t.transaction_date);
    const d = dailyMap.get(key) ?? { date: key, omzet: 0, gross_profit: 0, cost: 0, count: 0 };
    d.omzet += t.grand_total;
    d.gross_profit += gp;
    d.cost += t.total_cost;
    d.count += 1;
    dailyMap.set(key, d);
  }

  const expenses_by_category = sumExpenses(expenses);
  const capital_out = Object.values(expenses_by_category).reduce((a, b) => a + b, 0);
  const operating_expense = expenses_by_category.operasional + expenses_by_category.lainnya;

  const payments: PaymentBreakdown[] = PAYMENT_METHODS.map((method) => {
    const v = byMethod.get(method)!;
    return { method, count: v.count, amount: v.amount, percentage: omzet > 0 ? (v.amount / omzet) * 100 : 0 };
  });

  const days = fromKey && toKey ? enumerateDays(fromKey, toKey) : [...dailyMap.keys()].sort();
  const daily = days.map((k) => dailyMap.get(k) ?? { date: k, omzet: 0, gross_profit: 0, cost: 0, count: 0 });
  const activeDays = daily.filter((d) => d.count > 0);
  const peak = activeDays.reduce<DailyPoint | null>((p, d) => (!p || d.omzet > p.omzet ? d : p), null);

  return {
    transaction_count: valid.length,
    omzet,
    tax_total,
    discount_total,
    total_cost,
    gross_profit: gross,
    expenses_by_category,
    capital_out,
    operating_expense,
    net_profit: gross - operating_expense,
    payments,
    daily,
    peak_day: peak,
    avg_daily_omzet: activeDays.length ? Math.round(omzet / activeDays.length) : 0,
    active_days: activeDays.length,
  };
}

export interface BestSellerRow {
  key: string;
  name: string;
  code: string;
  quantity: number;
  revenue: number;
  gross_profit: number;
}

/** Peringkat terlaris dari transaction_items (hanya status completed). */
export function buildBestSellers(items: TransactionItem[], type: "product" | "service", limit = 20): BestSellerRow[] {
  const map = new Map<string, BestSellerRow>();
  for (const it of items) {
    if (it.status !== "completed" || it.item_type !== type) continue;
    const key = (type === "product" ? it.product_id : it.service_id) ?? it.item_name;
    const row = map.get(key) ?? { key, name: it.item_name, code: it.sku, quantity: 0, revenue: 0, gross_profit: 0 };
    row.quantity += it.quantity;
    row.revenue += it.subtotal;
    row.gross_profit += it.subtotal - it.cost_price * it.quantity;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, limit);
}
