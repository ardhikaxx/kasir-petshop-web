import "server-only";
import { db, NODE, revisions, invalidateCache } from "@/repositories/base";
import { transactionRepo } from "@/repositories/ledger";
import { AppError, conflict, notFound } from "@/lib/errors";
import { applyProductOp, pendingPath, safeKey, writePending } from "@/services/stock-ops";
import { nowISO } from "@/utils/date";
import type { StockMovement, Transaction, TransactionDetail } from "@/types";

/**
 * Pembatalan (void) transaksi — idempoten:
 * 1. klaim status completed -> cancelling dengan runTransaction (hanya satu pemanggil yang menang)
 * 2. kembalikan stok per produk memakai marker operasi (tidak bisa ganda)
 * 3. satu multi-path update: status cancelled, item cancelled, stock_movements reversal
 * Bila proses terputus di tengah, recovery melanjutkan (roll-forward) dari status 'cancelling'.
 */
export async function cancelTransaction(id: string, reason: string): Promise<TransactionDetail> {
  const t = await transactionRepo.get(id);
  if (!t) throw notFound("Transaksi");
  if (t.status === "cancelled") throw conflict("Transaksi ini sudah dibatalkan sebelumnya.", "ALREADY_CANCELLED");
  if (t.status !== "completed") throw conflict("Hanya transaksi berstatus selesai yang dapat dibatalkan.", "INVALID_STATUS");

  const claim = await db().transaction<string>(`${NODE.transactions}/${id}/status`, (cur) => {
    if (cur === null) return null;
    return cur === "completed" ? "cancelling" : undefined;
  });
  if (!claim.committed) throw conflict("Transaksi sudah dibatalkan atau sedang diproses pembatalan.", "ALREADY_CANCELLED");

  const payload = { transaction_id: id, reason };
  await writePending(`void_${id}`, "void", payload);
  return runVoid(payload);
}

export async function runVoid(payload: Record<string, unknown>): Promise<TransactionDetail> {
  const id = payload.transaction_id as string;
  const reason = (payload.reason as string) || "Dibatalkan";
  const t = await transactionRepo.get(id);
  if (!t) throw notFound("Transaksi");
  const items = await transactionRepo.items(id);
  if (t.status === "cancelled") {
    await db().remove(pendingPath(`void_${id}`));
    return { transaction: t, items };
  }

  const now = nowISO();
  const opKey = `rev_${id}`;
  const movements: StockMovement[] = [];
  let idx = 0;
  // gabungkan kuantitas per produk (satu operasi stok per produk)
  const perProduct = new Map<string, number>();
  for (const it of items) {
    if (it.item_type !== "product" || !it.product_id) continue; // layanan tidak punya stok
    perProduct.set(it.product_id, (perProduct.get(it.product_id) ?? 0) + it.quantity);
  }
  for (const [productId, qty] of perProduct) {
    idx += 1;
    try {
      const r = await applyProductOp(productId, opKey, () => ({ stockDelta: qty }));
      movements.push({
        id: `mv_${safeKey(opKey)}_${idx}`,
        product_id: productId,
        product_name: r.product.name,
        product_sku: r.product.sku,
        type: "reversal",
        quantity: qty,
        before_stock: r.before,
        after_stock: r.after,
        cost_price: items.find((i) => i.product_id === productId)?.cost_price ?? r.product.cost_price,
        reference_number: t.transaction_number,
        reference_type: "cancellation",
        reference_id: id,
        notes: `Pembatalan transaksi ${t.transaction_number}: ${reason}`,
        created_at: now,
        updated_at: now,
      });
    } catch (e) {
      // produk sudah tidak ada: lewati (tidak ada stok yang dapat dikembalikan)
      if (e instanceof AppError && e.status === 404) continue;
      throw e;
    }
  }

  const updates: Record<string, unknown> = {
    [`${NODE.transactions}/${id}/status`]: "cancelled",
    [`${NODE.transactions}/${id}/cancelled_at`]: now,
    [`${NODE.transactions}/${id}/cancel_reason`]: reason,
    [`${NODE.transactions}/${id}/notes`]: [t.notes, `[DIBATALKAN] ${reason}`].filter(Boolean).join("\n"),
    [`${NODE.transactions}/${id}/updated_at`]: now,
    [pendingPath(`void_${id}`)]: null,
    ...revisions("transactions", "transaction_items", "products", "stock_movements"),
  };
  for (const it of items) {
    updates[`${NODE.transaction_items}/${it.id}/status`] = "cancelled";
    updates[`${NODE.transaction_items}/${it.id}/updated_at`] = now;
  }
  for (const m of movements) updates[`${NODE.stock_movements}/${m.id}`] = m;
  await db().update(updates);
  invalidateCache("products");

  const fresh = (await transactionRepo.get(id)) as Transaction;
  return { transaction: fresh, items: await transactionRepo.items(id) };
}
