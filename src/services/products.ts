import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { db, NODE, revisions, invalidateCache, chunk } from "@/repositories/base";
import { categoryRepo, productRepo } from "@/repositories/catalog";
import { transactionRepo, movementRepo } from "@/repositories/ledger";
import { releaseUnique, reserveUnique, uniqueOwner } from "@/repositories/unique";
import { AppError, badRequest, conflict, notFound } from "@/lib/errors";
import { applyProductOp, pendingPath, writePending, safeKey } from "@/services/stock-ops";
import { stockStatus } from "@/lib/stock";
import { nowISO } from "@/utils/date";
import { paginate } from "@/utils/common";
import type { CapitalExpense, Paginated, Product, StockMovement } from "@/types";
import type { ProductInput } from "@/validators";

export interface ProductListQuery {
  q?: string;
  category_id?: string;
  stock?: "all" | "available" | "low" | "out";
  page?: number;
  pageSize?: number;
}

export async function listProducts(q: ProductListQuery): Promise<Paginated<Product>> {
  const term = (q.q ?? "").trim().toLowerCase();
  let list = await productRepo.all();
  if (term) {
    list = list.filter(
      (p) => p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term) || (p.barcode ?? "").toLowerCase().includes(term),
    );
  }
  if (q.category_id) list = list.filter((p) => p.category_id === (q.category_id === "none" ? null : q.category_id));
  if (q.stock && q.stock !== "all") list = list.filter((p) => stockStatus(p) === q.stock);
  list.sort((a, b) => a.name.localeCompare(b.name, "id"));
  return paginate(list, q.page ?? 1, q.pageSize ?? 15);
}

export async function generateSku(): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const sku = `PRD-${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
    if (!(await uniqueOwner("sku", sku))) return sku;
  }
  throw new AppError("Gagal membuat SKU otomatis, coba lagi", 500, "SKU_GEN");
}

async function assertCategory(id?: string | null) {
  if (!id) return;
  if (!(await categoryRepo.get(id))) throw badRequest("Kategori tidak ditemukan");
}

export async function createProduct(input: ProductInput): Promise<Product> {
  const d = db();
  await assertCategory(input.category_id);
  if (input.record_initial_capital && input.stock <= 0) throw badRequest("Stok awal harus lebih dari 0 untuk mencatat modal stok awal");

  const id = d.newKey(NODE.products);
  if (!(await reserveUnique("sku", input.sku, id))) throw conflict(`SKU "${input.sku}" sudah digunakan produk lain`, "DUPLICATE_SKU");
  if (input.barcode && !(await reserveUnique("barcode", input.barcode, id))) {
    await releaseUnique("sku", input.sku, id);
    throw conflict(`Barcode "${input.barcode}" sudah digunakan produk lain`, "DUPLICATE_BARCODE");
  }

  try {
    const now = nowISO();
    const product: Product = {
      id,
      category_id: input.category_id ?? null,
      sku: input.sku,
      barcode: input.barcode || "",
      name: input.name,
      type: input.type,
      unit: input.unit,
      cost_price: input.cost_price,
      selling_price: input.selling_price,
      stock: input.stock,
      min_stock: input.min_stock,
      description: input.description,
      is_active: input.is_active,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    const updates: Record<string, unknown> = { [`${NODE.products}/${id}`]: product };
    const touched = ["products"];

    if (input.stock > 0) {
      const mid = `mv_init_${id}`;
      const mv: StockMovement = {
        id: mid,
        product_id: id,
        product_name: input.name,
        product_sku: input.sku,
        type: "initial",
        quantity: input.stock,
        before_stock: 0,
        after_stock: input.stock,
        cost_price: input.cost_price,
        reference_type: "initial_stock",
        reference_id: id,
        notes: "Stok awal produk",
        created_at: now,
        updated_at: now,
      };
      updates[`${NODE.stock_movements}/${mid}`] = mv;
      touched.push("stock_movements");
      if (input.record_initial_capital) {
        const amount = input.initial_capital_total ?? input.cost_price * input.stock;
        if (amount > 0) {
          const eid = `ex_init_${id}`;
          const ex: CapitalExpense = {
            id: eid,
            expense_date: now,
            category: "kulakan",
            title: `Stok awal: ${input.name}`,
            amount,
            payment_method: input.initial_payment_method as CapitalExpense["payment_method"],
            stock_movement_id: mid,
            notes: `Modal stok awal ${input.stock} ${input.unit}`,
            created_at: now,
            updated_at: now,
          };
          updates[`${NODE.capital_expenses}/${eid}`] = ex;
          touched.push("capital_expenses");
        }
      }
    }
    Object.assign(updates, revisions(...touched));
    await d.update(updates);
    invalidateCache("products");
    return product;
  } catch (e) {
    await releaseUnique("sku", input.sku, id);
    await releaseUnique("barcode", input.barcode, id);
    throw e;
  }
}

/** Menjalankan edit produk (idempoten, dapat diulang oleh recovery). */
export async function runProductEdit(payload: Record<string, unknown>): Promise<Product> {
  const productId = payload.product_id as string;
  const opKey = payload.op_key as string;
  const patch = payload.patch as Partial<Product>;
  const newStock = payload.stock as number;
  const journalId = payload.journal_id as string;

  const res = await applyProductOp(productId, opKey, () => ({ setStock: newStock, patch }));
  const now = nowISO();
  const updates: Record<string, unknown> = { [pendingPath(journalId)]: null, ...revisions("products") };
  const delta = res.after - res.before;
  if (delta !== 0) {
    const mid = `mv_${safeKey(opKey)}`;
    const mv: StockMovement = {
      id: mid,
      product_id: productId,
      product_name: res.product.name,
      product_sku: res.product.sku,
      type: "adjustment",
      quantity: delta,
      before_stock: res.before,
      after_stock: res.after,
      cost_price: res.product.cost_price,
      reference_type: "correction",
      reference_id: productId,
      notes: "Koreksi stok melalui pengeditan produk",
      created_at: now,
      updated_at: now,
    };
    updates[`${NODE.stock_movements}/${mid}`] = mv;
    Object.assign(updates, revisions("stock_movements"));
  }
  await db().update(updates);
  invalidateCache("products");
  return res.product;
}

export async function updateProduct(id: string, input: ProductInput): Promise<Product> {
  const existing = await productRepo.get(id);
  if (!existing || existing.deleted_at) throw notFound("Produk");
  await assertCategory(input.category_id);

  const reservedNew: { kind: "sku" | "barcode"; value: string }[] = [];
  try {
    if (input.sku !== existing.sku) {
      if (!(await reserveUnique("sku", input.sku, id))) throw conflict(`SKU "${input.sku}" sudah digunakan produk lain`, "DUPLICATE_SKU");
      reservedNew.push({ kind: "sku", value: input.sku });
    }
    const newBarcode = input.barcode || "";
    if (newBarcode !== (existing.barcode ?? "") && newBarcode) {
      if (!(await reserveUnique("barcode", newBarcode, id))) throw conflict(`Barcode "${newBarcode}" sudah digunakan produk lain`, "DUPLICATE_BARCODE");
      reservedNew.push({ kind: "barcode", value: newBarcode });
    }
  } catch (e) {
    for (const r of reservedNew) await releaseUnique(r.kind, r.value, id);
    throw e;
  }

  const opKey = `edit_${randomUUID()}`;
  const journalId = opKey;
  const payload = {
    product_id: id,
    op_key: opKey,
    journal_id: journalId,
    stock: input.stock,
    patch: {
      category_id: input.category_id ?? null,
      sku: input.sku,
      barcode: input.barcode || "",
      name: input.name,
      type: input.type,
      unit: input.unit,
      cost_price: input.cost_price,
      selling_price: input.selling_price,
      min_stock: input.min_stock,
      description: input.description,
      is_active: input.is_active,
    },
  };
  await writePending(journalId, "product_edit", payload);
  const product = await runProductEdit(payload);
  if (input.sku !== existing.sku) await releaseUnique("sku", existing.sku, id);
  if ((input.barcode || "") !== (existing.barcode ?? "")) await releaseUnique("barcode", existing.barcode, id);
  return product;
}

export async function toggleProduct(id: string): Promise<Product> {
  const existing = await productRepo.get(id);
  if (!existing || existing.deleted_at) throw notFound("Produk");
  const res = await applyProductOp(id, `toggle_${randomUUID()}`, (p) => ({ patch: { is_active: !p.is_active } }));
  await db().update(revisions("products"));
  invalidateCache("products");
  return res.product;
}

export async function deleteProduct(id: string): Promise<{ mode: "soft" | "hard" }> {
  const d = db();
  const existing = await productRepo.get(id);
  if (!existing) throw notFound("Produk");
  const used = await transactionRepo.hasItemsForProduct(id);
  if (used) {
    const now = nowISO();
    await applyProductOp(id, `softdel_${randomUUID()}`, () => ({ patch: { is_active: false, deleted_at: now } }));
    await releaseUnique("sku", existing.sku, id);
    await releaseUnique("barcode", existing.barcode, id);
    await d.update(revisions("products"));
    invalidateCache("products");
    return { mode: "soft" };
  }
  // Belum pernah ditransaksikan: hapus permanen beserta mutasinya (tidak menyisakan referensi yatim)
  const movements = await movementRepo.byProduct(id);
  const updates: Record<string, unknown> = { [`${NODE.products}/${id}`]: null };
  for (const m of movements) updates[`${NODE.stock_movements}/${m.id}`] = null;
  const movementIds = new Set(movements.map((m) => m.id));
  const expenses = await d.get<Record<string, CapitalExpense>>(NODE.capital_expenses);
  for (const [eid, e] of Object.entries(expenses ?? {})) {
    if (e.stock_movement_id && movementIds.has(e.stock_movement_id)) updates[`${NODE.capital_expenses}/${eid}/stock_movement_id`] = null;
  }
  for (const part of chunk(Object.entries(updates), 400)) {
    await d.update({ ...Object.fromEntries(part), ...revisions("products", "stock_movements", "capital_expenses") });
  }
  await releaseUnique("sku", existing.sku, id);
  await releaseUnique("barcode", existing.barcode, id);
  invalidateCache("products");
  return { mode: "hard" };
}
