import "server-only";
import { productRepo, serviceRepo } from "@/repositories/catalog";
import { expenseRepo, transactionRepo } from "@/repositories/ledger";
import { dayEndISO, dayStartISO, todayKey, weekStartKey, monthStartKey, isValidDateKey, addDaysKey } from "@/utils/date";
import { badRequest } from "@/lib/errors";
import { buildBestSellers, buildPeriodSummary } from "@/lib/reports";
import { stockStatus } from "@/lib/stock";
import { paginate } from "@/utils/common";
import type { PaymentMethod, Transaction, TransactionStatus } from "@/types";

export function parseRange(sp: URLSearchParams): { from: string; to: string } {
  const from = sp.get("from") || monthStartKey();
  const to = sp.get("to") || todayKey();
  if (!isValidDateKey(from) || !isValidDateKey(to)) throw badRequest("Format tanggal tidak valid");
  if (from > to) throw badRequest("Tanggal mulai tidak boleh setelah tanggal akhir");
  return { from, to };
}

export async function getDashboard() {
  const today = todayKey();
  const from = dayStartISO(today);
  const to = dayEndISO(today);
  const weekStart = weekStartKey(today);

  const [txns, expenses, items, weekItems, products, services, recent] = await Promise.all([
    transactionRepo.range(from, to),
    expenseRepo.range(from, to),
    transactionRepo.itemsRange(from, to),
    transactionRepo.itemsRange(dayStartISO(weekStart), to),
    productRepo.all(),
    serviceRepo.all(),
    transactionRepo.recent(5),
  ]);

  const summary = buildPeriodSummary(txns, expenses, today, today);
  const completedItems = items.filter((i) => i.status === "completed");
  const costProducts = completedItems.filter((i) => i.item_type === "product").reduce((s, i) => s + i.cost_price * i.quantity, 0);
  const costServices = completedItems.filter((i) => i.item_type === "service").reduce((s, i) => s + i.cost_price * i.quantity, 0);

  const active = products.filter((p) => p.is_active);
  const lowStock = active.filter((p) => stockStatus(p) === "low").length;
  const outStock = active.filter((p) => stockStatus(p) === "out").length;
  const alertRows = active
    .filter((p) => stockStatus(p) !== "available")
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, "id"))
    .slice(0, 8);

  const weekRows = weekItems.filter((i) => i.status === "completed");
  const mixed = new Map<string, { name: string; code: string; type: string; quantity: number; revenue: number }>();
  for (const it of weekRows) {
    const k = `${it.item_type}:${it.product_id ?? it.service_id ?? it.item_name}`;
    const r = mixed.get(k) ?? { name: it.item_name, code: it.sku, type: it.item_type, quantity: 0, revenue: 0 };
    r.quantity += it.quantity;
    r.revenue += it.subtotal;
    mixed.set(k, r);
  }
  const topWeek = [...mixed.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 5);

  return {
    date: today,
    omzet: summary.omzet,
    transaction_count: summary.transaction_count,
    total_cost: summary.total_cost,
    cost_products: costProducts,
    cost_services: costServices,
    gross_profit: summary.gross_profit,
    operating_expense: summary.operating_expense,
    net_profit: summary.net_profit,
    active_products: active.length,
    active_services: services.filter((s) => s.is_active).length,
    capital_out: summary.capital_out,
    kulakan: summary.expenses_by_category.kulakan,
    operasional: summary.expenses_by_category.operasional,
    modal_awal: summary.expenses_by_category.modal_awal,
    lainnya: summary.expenses_by_category.lainnya,
    low_stock_count: lowStock,
    out_stock_count: outStock,
    payments: summary.payments,
    stock_alerts: alertRows,
    recent_transactions: recent,
    top_week: topWeek,
    week_start: weekStart,
  };
}

export async function getReport(from: string, to: string) {
  const fromISO = dayStartISO(from);
  const toISO = dayEndISO(to);
  const [txns, expenses] = await Promise.all([transactionRepo.range(fromISO, toISO), expenseRepo.range(fromISO, toISO)]);
  const summary = buildPeriodSummary(txns, expenses, from, to);
  return {
    from,
    to,
    summary,
    transactions: txns.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date)),
    expenses: expenses.sort((a, b) => b.expense_date.localeCompare(a.expense_date)),
  };
}

export async function getBestSellers(from: string, to: string) {
  const items = await transactionRepo.itemsRange(dayStartISO(from), dayEndISO(to));
  return {
    from,
    to,
    products: buildBestSellers(items, "product", 20),
    services: buildBestSellers(items, "service", 20),
  };
}

export interface TxListQuery {
  q?: string;
  payment_method?: PaymentMethod | "";
  status?: TransactionStatus | "";
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

/**
 * Riwayat transaksi. Strategi pembacaan: query rentang tanggal (index transaction_date);
 * tanpa rentang tanggal hanya 600 transaksi terbaru yang dibaca (bukan seluruh node).
 */
export async function listTransactions(q: TxListQuery) {
  const hasRange = (q.from && isValidDateKey(q.from)) || (q.to && isValidDateKey(q.to));
  let list: Transaction[];
  if (hasRange) {
    const from = q.from && isValidDateKey(q.from) ? dayStartISO(q.from) : "0000";
    const to = q.to && isValidDateKey(q.to) ? dayEndISO(q.to) : dayEndISO(addDaysKey(todayKey(), 1));
    list = await transactionRepo.range(from, to);
  } else {
    list = await transactionRepo.recent(600);
  }
  const term = (q.q ?? "").trim().toLowerCase();
  if (term) {
    list = list.filter(
      (t) =>
        t.transaction_number.toLowerCase().includes(term) ||
        (t.customer_name ?? "").toLowerCase().includes(term) ||
        (t.pet_name ?? "").toLowerCase().includes(term),
    );
  }
  if (q.payment_method) list = list.filter((t) => t.payment_method === q.payment_method);
  if (q.status) list = list.filter((t) => t.status === q.status);
  list.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
  return paginate(list, q.page ?? 1, q.pageSize ?? 15);
}
