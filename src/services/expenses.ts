import "server-only";
import { db, NODE, revisions } from "@/repositories/base";
import { expenseRepo } from "@/repositories/ledger";
import { dateKeyToISO, dayEndISO, dayStartISO, isValidDateKey, nowISO, wibDateKey } from "@/utils/date";
import { notFound } from "@/lib/errors";
import { paginate } from "@/utils/common";
import { sumExpenses } from "@/lib/reports";
import type { CapitalExpense, ExpenseCategory, Paginated, PaymentMethod } from "@/types";

export interface ExpenseQuery {
  q?: string;
  category?: ExpenseCategory | "";
  payment_method?: PaymentMethod | "";
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export async function filterExpenses(q: ExpenseQuery): Promise<CapitalExpense[]> {
  const from = q.from && isValidDateKey(q.from) ? dayStartISO(q.from) : "0000";
  const to = q.to && isValidDateKey(q.to) ? dayEndISO(q.to) : "9999";
  let list = q.from || q.to ? await expenseRepo.range(from, to) : await expenseRepo.all();
  const term = (q.q ?? "").trim().toLowerCase();
  if (term) list = list.filter((e) => e.title.toLowerCase().includes(term) || (e.notes ?? "").toLowerCase().includes(term));
  if (q.category) list = list.filter((e) => e.category === q.category);
  if (q.payment_method) list = list.filter((e) => e.payment_method === q.payment_method);
  return list.sort((a, b) => b.expense_date.localeCompare(a.expense_date));
}

export async function listExpenses(q: ExpenseQuery) {
  const all = await filterExpenses(q);
  const page: Paginated<CapitalExpense> = paginate(all, q.page ?? 1, q.pageSize ?? 20);
  const sums = sumExpenses(all);
  return {
    ...page,
    summary: {
      total: sums.operasional + sums.kulakan + sums.modal_awal + sums.lainnya,
      operasional_lainnya: sums.operasional + sums.lainnya,
      kulakan: sums.kulakan,
      modal_awal: sums.modal_awal,
    },
  };
}

interface ExpenseInput {
  expense_date: string;
  category: string;
  title: string;
  amount: number;
  payment_method: string;
  notes?: string;
}

export async function createExpense(input: ExpenseInput): Promise<CapitalExpense> {
  const id = db().newKey(NODE.capital_expenses);
  const now = nowISO();
  const e: CapitalExpense = {
    id,
    expense_date: dateKeyToISO(input.expense_date),
    category: input.category as ExpenseCategory,
    title: input.title,
    amount: input.amount,
    payment_method: input.payment_method as PaymentMethod,
    notes: input.notes ?? "",
    created_at: now,
    updated_at: now,
  };
  await db().update({ [`${NODE.capital_expenses}/${id}`]: e, ...revisions("capital_expenses") });
  return e;
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<CapitalExpense> {
  const cur = await expenseRepo.get(id);
  if (!cur) throw notFound("Pengeluaran");
  const sameDay = wibDateKey(cur.expense_date) === input.expense_date; // pertahankan jam bila tanggal tidak berubah
  const e: CapitalExpense = {
    ...cur,
    expense_date: sameDay ? cur.expense_date : dateKeyToISO(input.expense_date),
    category: input.category as ExpenseCategory,
    title: input.title,
    amount: input.amount,
    payment_method: input.payment_method as PaymentMethod,
    notes: input.notes ?? "",
    updated_at: nowISO(),
  };
  await db().update({ [`${NODE.capital_expenses}/${id}`]: e, ...revisions("capital_expenses") });
  return e;
}

export async function deleteExpense(id: string): Promise<void> {
  const cur = await expenseRepo.get(id);
  if (!cur) throw notFound("Pengeluaran");
  await db().update({ [`${NODE.capital_expenses}/${id}`]: null, ...revisions("capital_expenses") });
}
