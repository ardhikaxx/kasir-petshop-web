import "server-only";
import { db, NODE } from "@/repositories/base";
import type { PendingOp } from "@/services/stock-ops";
import { recoverCheckout } from "@/services/checkout";
import { runVoid } from "@/services/void";
import { runAdjust, runStockIn } from "@/services/inventory";
import { runProductEdit } from "@/services/products";

const g = globalThis as unknown as { __auroraRecoveryAt?: number };

export interface RecoveryReport {
  scanned: number;
  recovered: string[];
  failed: string[];
}

/**
 * Pulihkan operasi yang terputus (server crash / jaringan putus) berdasarkan jurnal `system/pending`.
 * - checkout: stok dikembalikan bila transaksi belum tersimpan (rollback)
 * - void, stock_in, adjust, product_edit: dilanjutkan sampai selesai (roll-forward, idempoten)
 */
export async function recoverPendingOperations(opts: { staleMs?: number; force?: boolean } = {}): Promise<RecoveryReport> {
  const staleMs = opts.staleMs ?? 90_000;
  const report: RecoveryReport = { scanned: 0, recovered: [], failed: [] };
  if (!opts.force && g.__auroraRecoveryAt && Date.now() - g.__auroraRecoveryAt < 30_000) return report;
  g.__auroraRecoveryAt = Date.now();

  const pending = await db().get<Record<string, PendingOp>>(`${NODE.system}/pending`);
  for (const [journalId, op] of Object.entries(pending ?? {})) {
    report.scanned += 1;
    if (Date.now() - op.at < staleMs) continue;
    try {
      switch (op.kind) {
        case "checkout":
          await recoverCheckout(op.payload, journalId);
          break;
        case "void":
          await runVoid(op.payload);
          break;
        case "stock_in":
          await runStockIn(op.payload);
          break;
        case "adjust":
          await runAdjust(op.payload);
          break;
        case "product_edit":
          await runProductEdit(op.payload);
          break;
        default:
          await db().remove(`${NODE.system}/pending/${journalId}`);
      }
      report.recovered.push(journalId);
    } catch (e) {
      console.error("[recovery] gagal memulihkan", journalId, e);
      report.failed.push(journalId);
    }
  }
  return report;
}
