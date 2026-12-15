import "server-only";
import { randomUUID } from "node:crypto";
import { db, NODE, revisions, invalidateCache } from "@/repositories/base";
import { productRepo } from "@/repositories/catalog";
import { movementRepo } from "@/repositories/ledger";
import { badRequest, notFound } from "@/lib/errors";
import { unitCostFromTotal } from "@/lib/calc";
import { applyProductOp, pendingPath, safeKey, writePending } from "@/services/stock-ops";
import { dayEndISO, dayStartISO, isValidDateKey, nowISO } from "@/utils/date";
import { paginate } from "@/utils/common";
import type { CapitalExpense, MovementType, Paginated, PaymentMethod, StockMovement } from "@/types";
import type { StockInInput } from "@/validators";

/* ---------------- Stok masuk ---------------- */

export async function stockIn(input: StockInInput): Promise<StockMovement> {
  const product = await productRepo.get(input.product_id);
  if (!product || product.deleted_at) throw notFound("Produk");
  const total = input.total_capital;
  const newCost = input.new_cost_price !== undefined && input.new_cost_price > 0
    ? input.new_cost_price
    : total !== undefined && total > 0
      ? unitCostFromTotal(total, input.quantity)
      : 0;
  if (input.record_expense && !(total && total > 0) && !(newCost > 0) && !(product.cost_price > 0)) {
    throw badRequest("Isi HPP atau total modal untuk mencatat belanja stok");
  }
  const opKey = `in_${safeKey(input.operation_key ?? randomUUID())}`;
  const payload = {
    journal_id: opKey,
    op_key: opKey,
    product_id: input.product_id,
    quantity: input.quantity,
    new_cost: newCost,
    total_capital: total ?? 0,
    record_expense: input.record_expense,
    payment_method: input.payment_method,
    supplier_invoice: input.supplier_invoice,
    notes: input.notes,
  };
  await writePending(opKey, "stock_in", payload);
  return runStockIn(payload);
}

export async function runStockIn(p: Record<string, unknown>): Promise<StockMovement> {
  const productId = p.product_id as string;
  const opKey = p.op_key as string;
  const qty = p.quantity as number;
  const newCost = p.new_cost as number;
  const res = await applyProductOp(productId, opKey, () => ({
    stockDelta: qty,
    patch: newCost > 0 ? { cost_price: newCost } : undefined,
  }));
  const now = nowISO();
  const cost = newCost > 0 ? newCost : res.product.cost_price;
  const mid = `mv_${safeKey(opKey)}`;
  const mv: StockMovement = {
    id: mid,
    product_id: productId,
    product_name: res.product.name,
    product_sku: res.product.sku,
    type: "in",
    quantity: qty,
    before_stock: res.before,
    after_stock: res.after,
    cost_price: cost,
    reference_number: (p.supplier_invoice as string) || undefined,
    reference_type: "restock",
    reference_id: productId,
    notes: (p.notes as string) || "Stok masuk",
    created_at: now,
    updated_at: now,
  };
  const updates: Record<string, unknown> = {
    [`${NODE.stock_movements}/${mid}`]: mv,
    [pendingPath(p.journal_id as string)]: null,
    ...revisions("products", "stock_movements"),
  };
  if (p.record_expense) {
    const total = p.total_capital as number;
    const amount = total > 0 ? total : cost * qty;
    if (amount > 0) {
      const eid = `ex_${safeKey(opKey)}`;
      const ex: CapitalExpense = {
        id: eid,
        expense_date: now,
        category: "kulakan",
        title: `Kulakan: ${res.product.name}`,
        amount,
        payment_method: p.payment_method as PaymentMethod,
        stock_movement_id: mid,
        supplier_invoice: (p.supplier_invoice as string) || undefined,
        notes: (p.notes as string) || `Stok masuk ${qty} ${res.product.unit}`,
        created_at: now,
        updated_at: now,
      };
      updates[`${NODE.capital_expenses}/${eid}`] = ex;
      Object.assign(updates, revisions("capital_expenses"));
    }
  }
  await db().update(updates);
  invalidateCache("products");
  return mv;
}

/* ---------------- Stock opname / koreksi ---------------- */

export async function adjustStock(input: {
  product_id: string;
  actual_stock: number;
  reason: string;
  notes?: string;
  operation_key?: string;
}): Promise<StockMovement | null> {
  const product = await productRepo.get(input.product_id);
  if (!product || product.deleted_at) throw notFound("Produk");
  const opKey = `adj_${safeKey(input.operation_key ?? randomUUID())}`;
  const payload = {
    journal_id: opKey,
    op_key: opKey,
    product_id: input.product_id,
    actual_stock: input.actual_stock,
    reason: input.reason,
    notes: input.notes ?? "",
  };
  await writePending(opKey, "adjust", payload);
  return runAdjust(payload);
}

export async function runAdjust(p: Record<string, unknown>): Promise<StockMovement | null> {
  const productId = p.product_id as string;
  const opKey = p.op_key as string;
  const res = await applyProductOp(productId, opKey, () => ({ setStock: p.actual_stock as number }));
  const delta = res.after - res.before;
  const updates: Record<string, unknown> = { [pendingPath(p.journal_id as string)]: null };
  let mv: StockMovement | null = null;
  if (delta !== 0) {
    const now = nowISO();
    const mid = `mv_${safeKey(opKey)}`;
    mv = {
      id: mid,
      product_id: productId,
      product_name: res.product.name,
      product_sku: res.product.sku,
      type: "adjustment",
      quantity: delta,
      before_stock: res.before,
      after_stock: res.after,
      cost_price: res.product.cost_price,
      reference_type: "stock_opname",
      reference_id: productId,
      notes: [p.reason as string, p.notes as string].filter(Boolean).join(" — "),
      created_at: now,
      updated_at: now,
    };
    updates[`${NODE.stock_movements}/${mid}`] = mv;
    Object.assign(updates, revisions("products", "stock_movements"));
  }
  await db().update(updates);
  invalidateCache("products");
  return mv;
}

/* ---------------- Daftar mutasi ---------------- */

export interface MovementQuery {
  product_id?: string;
  type?: MovementType | "";
  from?: string; // YYYY-MM-DD
  to?: string;
  page?: number;
  pageSize?: number;
}

export async function listMovements(q: MovementQuery): Promise<Paginated<StockMovement>> {
  let list: StockMovement[];
  if (q.product_id) {
    list = await movementRepo.byProduct(q.product_id);
  } else if (q.from || q.to) {
    const from = q.from && isValidDateKey(q.from) ? dayStartISO(q.from) : "0000";
    const to = q.to && isValidDateKey(q.to) ? dayEndISO(q.to) : "9999";
    list = await movementRepo.range(from, to);
  } else {
    list = await movementRepo.recent(1000);
  }
  if (q.from && isValidDateKey(q.from)) list = list.filter((m) => m.created_at >= dayStartISO(q.from!));
  if (q.to && isValidDateKey(q.to)) list = list.filter((m) => m.created_at <= dayEndISO(q.to!));
  if (q.type) list = list.filter((m) => m.type === q.type);
  list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return paginate(list, q.page ?? 1, q.pageSize ?? 20);
}
