import "server-only";
import { db, NODE, revisions, invalidateCache } from "@/repositories/base";
import { settingsRepo } from "@/repositories/settings";
import { productRepo, serviceRepo } from "@/repositories/catalog";
import { transactionRepo } from "@/repositories/ledger";
import { AppError, badRequest, conflict, notFound } from "@/lib/errors";
import { calculateTotals, CalcError, resolvePayment } from "@/lib/calc";
import { applyProductOp, pendingPath, safeKey, writePending } from "@/services/stock-ops";
import { compactDateKey, nowISO } from "@/utils/date";
import { encodeKey } from "@/utils/common";
import type {
  CheckoutRequest,
  PaymentMethod,
  PetType,
  Product,
  Service,
  StockMovement,
  Transaction,
  TransactionDetail,
  TransactionItem,
} from "@/types";

interface IdempotencyRecord {
  status: "processing" | "completed";
  started_at: number;
  transaction_id?: string;
}

const PROCESSING_TTL_MS = 60_000;
export const idemPath = (key: string) => `${NODE.system}/idempotency/${encodeKey(key)}`;

interface Line {
  kind: "product" | "service";
  id: string;
  quantity: number;
  product?: Product;
  service?: Service;
}

async function nextTransactionNumber(date = new Date()): Promise<string> {
  const day = compactDateKey(date);
  const res = await db().transaction<number>(`${NODE.system}/counters/daily/${day}`, (cur) => (cur ?? 0) + 1);
  if (!res.committed || res.value === null) throw new AppError("Gagal membuat nomor transaksi", 500, "COUNTER");
  return `PET-${day}-${String(res.value).padStart(4, "0")}`;
}

/** Hitung ulang & simpan transaksi. Server adalah sumber kebenaran harga, HPP, stok, diskon, pajak. */
export async function checkout(req: CheckoutRequest): Promise<TransactionDetail & { replayed: boolean }> {
  const d = db();
  const idem = idemPath(req.idempotency_key);

  // 1. Idempotensi: klaim kunci
  let existing: IdempotencyRecord | null = null;
  const claim = await d.transaction<IdempotencyRecord>(idem, (cur) => {
    existing = cur;
    if (cur === null) return { status: "processing", started_at: Date.now() };
    if (cur.status === "completed") return undefined;
    if (Date.now() - cur.started_at < PROCESSING_TTL_MS) return undefined;
    return { status: "processing", started_at: Date.now() }; // pengambilalihan setelah kedaluwarsa
  });
  if (!claim.committed) {
    const rec = (claim.value ?? existing) as IdempotencyRecord | null;
    if (rec?.status === "completed" && rec.transaction_id) {
      const t = await transactionRepo.get(rec.transaction_id);
      if (t) return { transaction: t, items: await transactionRepo.items(t.id), replayed: true };
    }
    throw conflict("Transaksi yang sama sedang diproses. Mohon tunggu.", "DUPLICATE_REQUEST");
  }

  try {
    const result = await processCheckout(req);
    return { ...result, replayed: false };
  } catch (e) {
    await d.remove(idem).catch(() => undefined); // izinkan retry dengan kunci yang sama
    throw e;
  }
}

async function processCheckout(req: CheckoutRequest): Promise<TransactionDetail> {
  const d = db();
  const settings = await settingsRepo.get();

  // 2. Gabungkan baris duplikat & baca ulang data master dari database
  const merged = new Map<string, Line>();
  for (const it of req.items) {
    const k = `${it.kind}:${it.id}`;
    const cur = merged.get(k);
    if (cur) cur.quantity += it.quantity;
    else merged.set(k, { kind: it.kind, id: it.id, quantity: it.quantity });
  }
  const lines = [...merged.values()];
  for (const l of lines) {
    if (l.kind === "product") {
      const p = await productRepo.get(l.id);
      if (!p || p.deleted_at) throw notFound("Produk dalam keranjang");
      if (!p.is_active) throw badRequest(`Produk "${p.name}" tidak aktif`);
      if (p.stock < l.quantity) throw new AppError(`Stok "${p.name}" tidak mencukupi (tersisa ${p.stock})`, 409, "INSUFFICIENT_STOCK");
      l.product = p;
    } else {
      const s = await serviceRepo.get(l.id);
      if (!s || s.deleted_at) throw notFound("Layanan dalam keranjang");
      if (!s.is_active) throw badRequest(`Layanan "${s.name}" tidak aktif`);
      l.service = s;
    }
  }

  // 3. Hitung ulang total
  let totals;
  let payment;
  try {
    totals = calculateTotals({
      lines: lines.map((l) => ({
        unit_price: l.product?.selling_price ?? l.service!.price,
        cost_price: l.product?.cost_price ?? l.service!.cost_price,
        quantity: l.quantity,
      })),
      discount_type: req.discount_type,
      discount_value: req.discount_value,
      tax_enabled: settings.tax_enabled,
      tax_percentage: settings.tax_percentage,
    });
    payment = resolvePayment(req.payment_method as PaymentMethod, totals.grand_total, req.payment_amount);
  } catch (e) {
    if (e instanceof CalcError) throw badRequest(e.message);
    throw e;
  }

  // 4. Nomor transaksi unik + jurnal pemulihan
  const txnId = d.newKey(NODE.transactions);
  const number = await nextTransactionNumber();
  const opKey = `sale_${txnId}`;
  const physical = lines.filter((l) => l.product);
  await writePending(`co_${txnId}`, "checkout", {
    txn_id: txnId,
    idempotency_key: req.idempotency_key,
    op_key: opKey,
    products: physical.map((l) => ({ id: l.id, qty: l.quantity })),
  });

  // 5. Kurangi stok per produk secara atomik (runTransaction); rollback bila ada yang gagal
  const done: { id: string; qty: number }[] = [];
  const stockResults = new Map<string, { before: number; after: number }>();
  try {
    for (const l of physical) {
      const r = await applyProductOp(l.id, opKey, (p) =>
        p.stock < l.quantity
          ? { error: `Stok "${p.name}" berubah dan tidak mencukupi (tersisa ${p.stock}). Perbarui keranjang.` }
          : { stockDelta: -l.quantity },
      );
      done.push({ id: l.id, qty: l.quantity });
      stockResults.set(l.id, { before: r.before, after: r.after });
    }
  } catch (e) {
    await undoStock(txnId, done);
    await d.remove(pendingPath(`co_${txnId}`));
    throw e;
  }

  // 6. Tulis transaksi + item + mutasi stok secara atomik (satu multi-path update)
  const now = nowISO();
  const items: TransactionItem[] = [];
  const movements: StockMovement[] = [];
  lines.forEach((l, idx) => {
    const itemId = `${txnId}_${String(idx + 1).padStart(3, "0")}`;
    const unitPrice = l.product?.selling_price ?? l.service!.price;
    const cost = l.product?.cost_price ?? l.service!.cost_price;
    items.push({
      id: itemId,
      transaction_id: txnId,
      item_type: l.kind,
      ...(l.product ? { product_id: l.id } : { service_id: l.id }),
      item_name: l.product?.name ?? l.service!.name,
      sku: l.product?.sku ?? l.service!.code,
      unit: l.product?.unit,
      cost_price: cost,
      unit_price: unitPrice,
      quantity: l.quantity,
      discount: 0,
      subtotal: unitPrice * l.quantity,
      transaction_date: now,
      status: "completed",
      created_at: now,
      updated_at: now,
    });
    if (l.product) {
      const sr = stockResults.get(l.id)!;
      movements.push({
        id: `mv_${safeKey(opKey)}_${idx + 1}`,
        product_id: l.id,
        product_name: l.product.name,
        product_sku: l.product.sku,
        type: "sale",
        quantity: -l.quantity,
        before_stock: sr.before,
        after_stock: sr.after,
        cost_price: cost,
        reference_number: number,
        reference_type: "sale",
        reference_id: txnId,
        notes: "Penjualan kasir",
        created_at: now,
        updated_at: now,
      });
    }
  });

  const transaction: Transaction = {
    id: txnId,
    transaction_number: number,
    transaction_date: now,
    customer_name: req.customer_name ?? "",
    pet_name: req.pet_name ?? "",
    pet_type: (req.pet_type as PetType | "") ?? "",
    subtotal: totals.subtotal,
    discount_type: req.discount_type,
    discount_value: req.discount_type === "none" ? 0 : req.discount_value,
    discount_amount: totals.discount_amount,
    tax_percentage: totals.tax_percentage,
    tax_amount: totals.tax_amount,
    grand_total: totals.grand_total,
    total_cost: totals.total_cost,
    payment_method: req.payment_method,
    payment_amount: payment.payment_amount,
    change_amount: payment.change_amount,
    payment_notes: req.payment_notes ?? "",
    status: "completed",
    notes: req.notes ?? "",
    cashier_name: "Kasir Aurora",
    item_count: lines.reduce((s, l) => s + l.quantity, 0),
    idempotency_key: req.idempotency_key,
    created_at: now,
    updated_at: now,
  };

  const updates: Record<string, unknown> = {
    [`${NODE.transactions}/${txnId}`]: transaction,
    [idemPath(req.idempotency_key)]: { status: "completed", started_at: Date.now(), transaction_id: txnId } satisfies IdempotencyRecord,
    [pendingPath(`co_${txnId}`)]: null,
    ...revisions("transactions", "transaction_items", "products", "stock_movements"),
  };
  for (const it of items) updates[`${NODE.transaction_items}/${it.id}`] = it;
  for (const m of movements) updates[`${NODE.stock_movements}/${m.id}`] = m;

  try {
    await d.update(updates);
  } catch (e) {
    // penulisan final gagal: kembalikan stok agar tidak ada stok terpotong tanpa transaksi
    await undoStock(txnId, done);
    await d.remove(pendingPath(`co_${txnId}`)).catch(() => undefined);
    throw e;
  }
  invalidateCache("products");
  return { transaction, items };
}

/** Kembalikan stok hasil checkout yang gagal. Idempoten, hanya berlaku bila operasi jual sudah diterapkan. */
export async function undoStock(txnId: string, done: { id: string; qty: number }[]): Promise<void> {
  const saleKey = safeKey(`sale_${txnId}`);
  for (const p of done) {
    await applyProductOp(p.id, `undo_${txnId}`, (cur) => {
      const raw = cur as Product & { applied_ops?: Record<string, unknown> };
      if (!raw.applied_ops?.[saleKey]) return { noop: true };
      return { stockDelta: p.qty };
    }).catch((e) => console.error("[undoStock] gagal memulihkan stok", p.id, e));
  }
  invalidateCache("products");
}

/** Recovery checkout yang terputus di tengah jalan. */
export async function recoverCheckout(payload: Record<string, unknown>, journalId: string): Promise<void> {
  const txnId = payload.txn_id as string;
  const t = await transactionRepo.get(txnId);
  if (!t) {
    const products = (payload.products as { id: string; qty: number }[]) ?? [];
    await undoStock(txnId, products);
    const key = payload.idempotency_key as string | undefined;
    if (key) await db().remove(idemPath(key));
  }
  await db().remove(pendingPath(journalId));
}
