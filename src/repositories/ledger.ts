import "server-only";
import { db, NODE, withId } from "./base";
import type { CapitalExpense, StockMovement, Transaction, TransactionItem } from "@/types";

const normTx = (t: Transaction, id?: string): Transaction => ({
  ...t,
  id: t.id ?? id ?? "",
  customer_name: t.customer_name ?? "",
  pet_name: t.pet_name ?? "",
  pet_type: t.pet_type ?? "",
  notes: t.notes ?? "",
  discount_amount: t.discount_amount ?? 0,
  discount_value: t.discount_value ?? 0,
  tax_amount: t.tax_amount ?? 0,
  tax_percentage: t.tax_percentage ?? 0,
  change_amount: t.change_amount ?? 0,
  cashier_name: t.cashier_name ?? "Kasir Aurora",
});

export const transactionRepo = {
  async get(id: string): Promise<Transaction | null> {
    const raw = await db().get<Transaction>(`${NODE.transactions}/${id}`);
    return raw ? normTx(raw, id) : null;
  },
  async items(transactionId: string): Promise<TransactionItem[]> {
    const rows = await db().query<TransactionItem>(NODE.transaction_items, { orderBy: "transaction_id", equalTo: transactionId });
    return rows.map((r) => ({ ...r.value, id: r.value.id ?? r.key })).sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
  /** Query rentang tanggal (ISO UTC) memakai index transaction_date. */
  async range(fromISO: string, toISO: string): Promise<Transaction[]> {
    const rows = await db().query<Transaction>(NODE.transactions, { orderBy: "transaction_date", startAt: fromISO, endAt: toISO });
    return rows.map((r) => normTx(r.value, r.key));
  },
  async recent(limit: number): Promise<Transaction[]> {
    const rows = await db().query<Transaction>(NODE.transactions, { orderBy: "transaction_date", limitToLast: limit });
    return rows.map((r) => normTx(r.value, r.key)).reverse();
  },
  async itemsRange(fromISO: string, toISO: string): Promise<TransactionItem[]> {
    const rows = await db().query<TransactionItem>(NODE.transaction_items, { orderBy: "transaction_date", startAt: fromISO, endAt: toISO });
    return rows.map((r) => ({ ...r.value, id: r.value.id ?? r.key }));
  },
  async hasItemsForProduct(productId: string): Promise<boolean> {
    const rows = await db().query(NODE.transaction_items, { orderBy: "product_id", equalTo: productId, limitToFirst: 1 });
    return rows.length > 0;
  },
};

export const expenseRepo = {
  async get(id: string): Promise<CapitalExpense | null> {
    const raw = await db().get<CapitalExpense>(`${NODE.capital_expenses}/${id}`);
    return raw ? { ...raw, id } : null;
  },
  async range(fromISO: string, toISO: string): Promise<CapitalExpense[]> {
    const rows = await db().query<CapitalExpense>(NODE.capital_expenses, { orderBy: "expense_date", startAt: fromISO, endAt: toISO });
    return rows.map((r) => ({ ...r.value, id: r.value.id ?? r.key, notes: r.value.notes ?? "" }));
  },
  async all(): Promise<CapitalExpense[]> {
    return withId(await db().get<Record<string, CapitalExpense>>(NODE.capital_expenses));
  },
};

export const movementRepo = {
  async range(fromISO: string, toISO: string): Promise<StockMovement[]> {
    const rows = await db().query<StockMovement>(NODE.stock_movements, { orderBy: "created_at", startAt: fromISO, endAt: toISO });
    return rows.map((r) => ({ ...r.value, id: r.value.id ?? r.key }));
  },
  async recent(limit: number): Promise<StockMovement[]> {
    const rows = await db().query<StockMovement>(NODE.stock_movements, { orderBy: "created_at", limitToLast: limit });
    return rows.map((r) => ({ ...r.value, id: r.value.id ?? r.key })).reverse();
  },
  async byProduct(productId: string): Promise<StockMovement[]> {
    const rows = await db().query<StockMovement>(NODE.stock_movements, { orderBy: "product_id", equalTo: productId });
    return rows.map((r) => ({ ...r.value, id: r.value.id ?? r.key }));
  },
};
