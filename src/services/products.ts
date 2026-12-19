import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { db, NODE, revisions, invalidateCache, chunk } from "@/repositories/base";
import { categoryRepo, productRepo } from "@/repositories/catalog";
import { transactionRepo, movementRepo, expenseRepo } from "@/repositories/ledger";
import { releaseUnique, reserveUnique, uniqueOwner } from "@/repositories/unique";
import { AppError, badRequest, conflict, notFound } from "@/lib/errors";
import { applyProductOp, pendingPath, writePending, safeKey } from "@/services/stock-ops";
import { stockStatus } from "@/lib/stock";
import { dateKeyToISO, nowISO, wibDateKey } from "@/utils/date";
import { paginate } from "@/utils/common";
import type {
  CapitalExpense,
  InitialCapitalCategory,
  InitialCapitalSource,
  Paginated,
  PaymentMethod,
  Product,
  ProductInitialCapitalStatus,
  StockMovement,
  UnrecordedInitialCapitalItem,
} from "@/types";
import type { BulkInitialCapitalInput, ProductInput, RecordInitialCapitalInput } from "@/validators";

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
          const eid = initialExpenseId(id);
          const ex: CapitalExpense = {
            id: eid,
            expense_date: now,
            category: (input.initial_capital_category ?? "kulakan") as InitialCapitalCategory,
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

/* ---------------- Modal stok awal (status, catat susulan & rekap massal) ---------------- */

export const initialMovementId = (productId: string) => `mv_init_${productId}`;
export const initialExpenseId = (productId: string) => `ex_init_${productId}`;

function computeInitialCapitalSuggestion(
  product: Product,
  initMovement: StockMovement | null,
): {
  suggested_quantity: number;
  suggested_cost_price: number;
  suggested_amount: number;
  suggested_date: string;
  source: InitialCapitalSource;
} {
  const fallbackDate = wibDateKey(product.created_at || nowISO());
  if (initMovement && initMovement.quantity > 0) {
    const qty = initMovement.quantity;
    const cost = initMovement.cost_price > 0 ? initMovement.cost_price : product.cost_price;
    return {
      suggested_quantity: qty,
      suggested_cost_price: cost,
      suggested_amount: Math.max(0, cost * qty),
      suggested_date: wibDateKey(initMovement.created_at || product.created_at || nowISO()),
      source: "initial_movement",
    };
  }
  if (product.stock > 0) {
    return {
      suggested_quantity: product.stock,
      suggested_cost_price: product.cost_price,
      suggested_amount: Math.max(0, product.cost_price * product.stock),
      suggested_date: fallbackDate,
      source: "current_stock",
    };
  }
  return {
    suggested_quantity: 0,
    suggested_cost_price: product.cost_price,
    suggested_amount: 0,
    suggested_date: fallbackDate,
    source: "none",
  };
}

function buildRecordedInitialProductSet(expenses: CapitalExpense[]): Set<string> {
  const ids = new Set<string>();
  for (const e of expenses) {
    if (e.id.startsWith("ex_init_")) ids.add(e.id.slice("ex_init_".length));
    if (e.stock_movement_id?.startsWith("mv_init_")) ids.add(e.stock_movement_id.slice("mv_init_".length));
  }
  return ids;
}

async function fetchInitialMovementMap(): Promise<Map<string, StockMovement>> {
  const rows = await db().query<StockMovement>(NODE.stock_movements, { orderBy: "type", equalTo: "initial" });
  const map = new Map<string, StockMovement>();
  for (const r of rows) {
    const mv: StockMovement = { ...r.value, id: r.value.id ?? r.key };
    if (!mv.product_id) continue;
    const prev = map.get(mv.product_id);
    if (!prev || mv.id === initialMovementId(mv.product_id)) map.set(mv.product_id, mv);
  }
  return map;
}

/** Cek status pencatatan modal stok awal untuk satu produk (O(1) baca langsung). */
export async function getProductInitialCapitalStatus(product: Product): Promise<ProductInitialCapitalStatus> {
  const eid = initialExpenseId(product.id);
  const mid = initialMovementId(product.id);
  const [rawExpense, rawMovement] = await Promise.all([
    db().get<CapitalExpense>(`${NODE.capital_expenses}/${eid}`),
    db().get<StockMovement>(`${NODE.stock_movements}/${mid}`),
  ]);
  const expense = rawExpense ? { ...rawExpense, id: rawExpense.id ?? eid, notes: rawExpense.notes ?? "" } : null;
  const initMovement = rawMovement ? { ...rawMovement, id: rawMovement.id ?? mid } : null;
  const suggestion = computeInitialCapitalSuggestion(product, initMovement);
  return {
    recorded: Boolean(expense),
    skipped: Boolean(product.initial_capital_skipped) && !expense,
    expense,
    ...suggestion,
  };
}

/** Catat modal stok awal susulan untuk satu produk (tanpa mengubah stok) atau tandai diabaikan. */
export async function recordProductInitialCapital(
  productId: string,
  input: RecordInitialCapitalInput,
): Promise<{ expense: CapitalExpense | null; status: ProductInitialCapitalStatus }> {
  const product = await productRepo.get(productId);
  if (!product || product.deleted_at) throw notFound("Produk");
  const d = db();
  const now = nowISO();

  if (input.action === "skip") {
    await d.update({
      [`${NODE.products}/${productId}/initial_capital_skipped`]: true,
      [`${NODE.products}/${productId}/updated_at`]: now,
      ...revisions("products"),
    });
    invalidateCache("products");
    const status = await getProductInitialCapitalStatus({ ...product, initial_capital_skipped: true });
    return { expense: status.expense, status };
  }

  if (input.action === "unskip") {
    await d.update({
      [`${NODE.products}/${productId}/initial_capital_skipped`]: null,
      [`${NODE.products}/${productId}/updated_at`]: now,
      ...revisions("products"),
    });
    invalidateCache("products");
    const status = await getProductInitialCapitalStatus({ ...product, initial_capital_skipped: false });
    return { expense: status.expense, status };
  }

  const eid = initialExpenseId(productId);
  const mid = initialMovementId(productId);
  const [existingExp, rawMv] = await Promise.all([
    d.get<CapitalExpense>(`${NODE.capital_expenses}/${eid}`),
    d.get<StockMovement>(`${NODE.stock_movements}/${mid}`),
  ]);
  if (existingExp) {
    throw conflict("Modal stok awal untuk produk ini sudah tercatat di Modal & Pengeluaran", "INITIAL_CAPITAL_EXISTS");
  }

  const initMv = rawMv ? { ...rawMv, id: rawMv.id ?? mid } : null;
  const defaultNotes = initMv
    ? `Modal stok awal ${initMv.quantity} ${product.unit} (catat susulan)`
    : product.stock > 0
      ? `Modal stok awal ${product.stock} ${product.unit} (catat susulan)`
      : "Modal stok awal (catat susulan)";

  const ex: CapitalExpense = {
    id: eid,
    expense_date: dateKeyToISO(input.expense_date),
    category: input.category as InitialCapitalCategory,
    title: `Stok awal: ${product.name}`,
    amount: input.amount,
    payment_method: input.payment_method as PaymentMethod,
    ...(initMv ? { stock_movement_id: initMv.id } : {}),
    notes: input.notes || defaultNotes,
    created_at: now,
    updated_at: now,
  };

  const updates: Record<string, unknown> = {
    [`${NODE.capital_expenses}/${eid}`]: ex,
    ...revisions("capital_expenses", ...(product.initial_capital_skipped ? ["products"] : [])),
  };
  if (product.initial_capital_skipped) {
    updates[`${NODE.products}/${productId}/initial_capital_skipped`] = null;
  }

  await d.update(updates);
  if (product.initial_capital_skipped) invalidateCache("products");
  const status = await getProductInitialCapitalStatus({ ...product, initial_capital_skipped: false });
  return { expense: ex, status };
}

/** Daftar produk non-terhapus yang modal stok awalnya belum tercatat dan belum diabaikan. */
export async function listUnrecordedInitialCapital(): Promise<{
  items: UnrecordedInitialCapitalItem[];
  count: number;
  total_amount: number;
}> {
  const [products, expenses, initMvMap] = await Promise.all([
    productRepo.all(),
    expenseRepo.all(),
    fetchInitialMovementMap(),
  ]);
  const recordedIds = buildRecordedInitialProductSet(expenses);

  const items: UnrecordedInitialCapitalItem[] = [];
  for (const p of products) {
    if (p.deleted_at || p.initial_capital_skipped || recordedIds.has(p.id)) continue;
    const suggestion = computeInitialCapitalSuggestion(p, initMvMap.get(p.id) ?? null);
    if (suggestion.suggested_amount <= 0) continue;
    items.push({
      product_id: p.id,
      sku: p.sku,
      name: p.name,
      unit: p.unit,
      created_at: p.created_at,
      suggested_date: suggestion.suggested_date,
      suggested_quantity: suggestion.suggested_quantity,
      suggested_cost_price: suggestion.suggested_cost_price,
      suggested_amount: suggestion.suggested_amount,
      source: suggestion.source,
      current_stock: p.stock,
    });
  }

  items.sort((a, b) => b.created_at.localeCompare(a.created_at) || a.name.localeCompare(b.name, "id"));
  const total_amount = items.reduce((s, it) => s + it.suggested_amount, 0);
  return { items, count: items.length, total_amount };
}

/** Catat modal stok awal massal untuk produk lama (idempoten, tidak menimpa catatan lama, tidak mengubah stok). */
export async function bulkRecordInitialCapital(input: BulkInitialCapitalInput): Promise<{
  recorded_count: number;
  skipped_existing_count: number;
  ignored_count: number;
  total_amount: number;
}> {
  const [products, expenses, initMvMap] = await Promise.all([
    productRepo.all(),
    expenseRepo.all(),
    fetchInitialMovementMap(),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const recordedIds = buildRecordedInitialProductSet(expenses);

  const d = db();
  const now = nowISO();
  const updates: Record<string, unknown> = {};
  const processed = new Set<string>();

  let recorded_count = 0;
  let skipped_existing_count = 0;
  let ignored_count = 0;
  let total_amount = 0;
  let touchedExpenses = false;
  let touchedProducts = false;

  for (const item of input.items) {
    if (processed.has(item.product_id)) continue;
    processed.add(item.product_id);
    const p = productMap.get(item.product_id);
    if (!p || p.deleted_at) continue;
    if (recordedIds.has(p.id)) {
      skipped_existing_count += 1;
      continue;
    }

    const initMv = initMvMap.get(p.id) ?? null;
    const suggestion = computeInitialCapitalSuggestion(p, initMv);
    const amount = item.amount ?? suggestion.suggested_amount;
    if (amount <= 0) continue;

    const expenseDate =
      input.date_mode === "custom" && input.expense_date
        ? dateKeyToISO(input.expense_date)
        : initMv?.created_at || p.created_at || now;
    const defaultNotes = initMv
      ? `Modal stok awal ${initMv.quantity} ${p.unit} (catat susulan)`
      : `Modal stok awal ${suggestion.suggested_quantity} ${p.unit} (catat susulan)`;

    const eid = initialExpenseId(p.id);
    const ex: CapitalExpense = {
      id: eid,
      expense_date: expenseDate,
      category: input.category as InitialCapitalCategory,
      title: `Stok awal: ${p.name}`,
      amount,
      payment_method: input.payment_method as PaymentMethod,
      ...(initMv ? { stock_movement_id: initMv.id } : {}),
      notes: input.notes || defaultNotes,
      created_at: now,
      updated_at: now,
    };

    updates[`${NODE.capital_expenses}/${eid}`] = ex;
    touchedExpenses = true;
    if (p.initial_capital_skipped) {
      updates[`${NODE.products}/${p.id}/initial_capital_skipped`] = null;
      touchedProducts = true;
    }

    recordedIds.add(p.id);
    recorded_count += 1;
    total_amount += amount;
  }

  for (const pid of input.skip_product_ids ?? []) {
    if (processed.has(pid) || recordedIds.has(pid)) continue;
    processed.add(pid);
    const p = productMap.get(pid);
    if (!p || p.deleted_at || p.initial_capital_skipped) continue;
    updates[`${NODE.products}/${p.id}/initial_capital_skipped`] = true;
    updates[`${NODE.products}/${p.id}/updated_at`] = now;
    touchedProducts = true;
    ignored_count += 1;
  }

  const entries = Object.entries(updates);
  if (entries.length > 0) {
    const revNodes = [
      ...(touchedExpenses ? ["capital_expenses"] : []),
      ...(touchedProducts ? ["products"] : []),
    ];
    for (const part of chunk(entries, 400)) {
      await d.update({ ...Object.fromEntries(part), ...revisions(...revNodes) });
    }
    if (touchedProducts) invalidateCache("products");
  }

  return { recorded_count, skipped_existing_count, ignored_count, total_amount };
}
