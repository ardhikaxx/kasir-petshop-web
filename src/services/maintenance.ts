import "server-only";
import { db, NODE, chunk, revisions, invalidateCache } from "@/repositories/base";
import { nowISO } from "@/utils/date";

/**
 * Reset riwayat transaksi: hapus transactions, transaction_items, stock movements bertipe penjualan
 * (sale/reversal), counter harian, dan kunci idempotensi. Produk, kategori, layanan, modal, dan pengaturan TIDAK disentuh.
 * Stok produk saat ini dipertahankan apa adanya.
 */
export async function resetTransactionHistory(): Promise<{ transactions: number; items: number; movements: number }> {
  const d = db();
  const [txKeys, itemKeys, sales, reversals] = await Promise.all([
    d.get<Record<string, unknown>>(NODE.transactions),
    d.get<Record<string, unknown>>(NODE.transaction_items),
    d.query(NODE.stock_movements, { orderBy: "type", equalTo: "sale" }),
    d.query(NODE.stock_movements, { orderBy: "type", equalTo: "reversal" }),
  ]);
  const movementKeys = [...sales, ...reversals].map((m) => m.key);

  await d.set(NODE.transactions, null);
  await d.set(NODE.transaction_items, null);
  for (const part of chunk(movementKeys, 400)) {
    await d.update(Object.fromEntries(part.map((k) => [`${NODE.stock_movements}/${k}`, null])));
  }
  const now = nowISO();
  await d.update({
    [`${NODE.system}/counters/daily`]: null,
    [`${NODE.system}/idempotency`]: null,
    [`${NODE.system}/metadata/last_transaction_reset_at`]: now,
    [`${NODE.system}/metadata/updated_at`]: now,
    ...revisions("transactions", "transaction_items", "stock_movements"),
  });
  invalidateCache();
  return { transactions: Object.keys(txKeys ?? {}).length, items: Object.keys(itemKeys ?? {}).length, movements: movementKeys.length };
}
