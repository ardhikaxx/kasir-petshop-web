import "server-only";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { db, NODE, revisions, invalidateCache } from "@/repositories/base";
import { buildUniqueIndex } from "@/repositories/unique";
import { AppError, badRequest, notFound } from "@/lib/errors";
import { APP_NAME, SCHEMA_VERSION } from "@/services/init";
import { nowISO, wibDateKey } from "@/utils/date";
import { timestampForFile } from "@/lib/csv";

const BACKUP_DIR = path.join(process.cwd(), "backups");
const MAX_RESTORE_BYTES = 100 * 1024 * 1024; // 100MB

const PUBLIC_NODES = [
  NODE.categories,
  NODE.products,
  NODE.services,
  NODE.stock_movements,
  NODE.transactions,
  NODE.transaction_items,
  NODE.capital_expenses,
] as const;

export interface BackupPayload {
  app: string;
  schema_version: number;
  created_at: string;
  date_wib: string;
  counts: Record<string, number>;
  data: {
    settings: Record<string, unknown>;
    categories: Record<string, unknown>;
    products: Record<string, unknown>;
    services: Record<string, unknown>;
    stock_movements: Record<string, unknown>;
    transactions: Record<string, unknown>;
    transaction_items: Record<string, unknown>;
    capital_expenses: Record<string, unknown>;
    system?: Record<string, unknown>;
  };
}

function stripPinHash(settings: Record<string, unknown> | null): Record<string, unknown> {
  if (!settings) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(settings)) {
    if (k !== "feature_pin_hash") out[k] = v;
  }
  return out;
}

/** Baca snapshot database untuk ekspor JSON publik (tanpa hash PIN) atau backup penuh. */
export async function buildSnapshot(includeSecurity = false): Promise<BackupPayload> {
  const d = db();
  const [settings, categories, products, services, stock_movements, transactions, transaction_items, capital_expenses, system] =
    await Promise.all([
      d.get<Record<string, unknown>>(NODE.settings),
      d.get<Record<string, unknown>>(NODE.categories),
      d.get<Record<string, unknown>>(NODE.products),
      d.get<Record<string, unknown>>(NODE.services),
      d.get<Record<string, unknown>>(NODE.stock_movements),
      d.get<Record<string, unknown>>(NODE.transactions),
      d.get<Record<string, unknown>>(NODE.transaction_items),
      d.get<Record<string, unknown>>(NODE.capital_expenses),
      includeSecurity ? d.get<Record<string, unknown>>(NODE.system) : Promise.resolve(null),
    ]);

  const data = {
    settings: includeSecurity ? (settings ?? {}) : stripPinHash(settings),
    categories: categories ?? {},
    products: products ?? {},
    services: services ?? {},
    stock_movements: stock_movements ?? {},
    transactions: transactions ?? {},
    transaction_items: transaction_items ?? {},
    capital_expenses: capital_expenses ?? {},
    ...(includeSecurity && system ? { system } : {}),
  };

  const counts = {
    settings: Object.keys(data.settings).length,
    categories: Object.keys(data.categories).length,
    products: Object.keys(data.products).length,
    services: Object.keys(data.services).length,
    stock_movements: Object.keys(data.stock_movements).length,
    transactions: Object.keys(data.transactions).length,
    transaction_items: Object.keys(data.transaction_items).length,
    capital_expenses: Object.keys(data.capital_expenses).length,
  };

  return {
    app: APP_NAME,
    schema_version: SCHEMA_VERSION,
    created_at: nowISO(),
    date_wib: wibDateKey(),
    counts,
    data,
  };
}

export async function createBackupFile(prefix = "backup"): Promise<{ filename: string; size: number; counts: Record<string, number>; created_at: string }> {
  await mkdir(BACKUP_DIR, { recursive: true });
  // Backup internal menyimpan snapshot lengkap (termasuk settings tanpa secret env)
  const snapshot = await buildSnapshot(false);
  const filename = `${prefix}-${timestampForFile()}.json`;
  const json = JSON.stringify(snapshot, null, 2);
  await writeFile(path.join(BACKUP_DIR, filename), json, "utf8");
  return { filename, size: Buffer.byteLength(json, "utf8"), counts: snapshot.counts, created_at: snapshot.created_at };
}

export async function listBackupFiles(): Promise<{ filename: string; size: number; created_at: string }[]> {
  await mkdir(BACKUP_DIR, { recursive: true });
  const files = await readdir(BACKUP_DIR);
  const out: { filename: string; size: number; created_at: string }[] = [];
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const st = await stat(path.join(BACKUP_DIR, f));
    out.push({ filename: f, size: st.size, created_at: st.mtime.toISOString() });
  }
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function readBackupFile(filename: string): Promise<Buffer> {
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(filename)) throw badRequest("Nama file backup tidak valid");
  try {
    return await readFile(path.join(BACKUP_DIR, filename));
  } catch {
    throw notFound("File backup");
  }
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== "object") throw badRequest("Format file backup tidak valid");
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schema_version !== "number" || obj.schema_version > SCHEMA_VERSION) {
    throw badRequest("Versi skema backup tidak didukung");
  }
  const data = obj.data as Record<string, unknown> | undefined;
  if (!data || typeof data !== "object") throw badRequest("Node data tidak ditemukan dalam file backup");
  for (const reqNode of ["products", "categories", "transactions", "settings"]) {
    if (!(reqNode in data) || typeof data[reqNode] !== "object" || data[reqNode] === null) {
      throw badRequest(`Node wajib "${reqNode}" tidak ditemukan atau tidak valid`);
    }
  }
  return obj as unknown as BackupPayload;
}

/**
 * Restore database dari payload JSON dengan pengaman:
 * 1. Validasi struktur & ukuran (< 100MB).
 * 2. Buat backup pengaman otomatis sebelum menimpa.
 * 3. Pertahankan feature_pin_hash yang aktif jika backup tidak menyertakannya.
 * 4. Bangun ulang indeks keunikan & rollback jika penulisan gagal.
 */
export async function restoreFromJsonText(jsonText: string): Promise<{ safety_backup: string; counts: Record<string, number> }> {
  if (Buffer.byteLength(jsonText, "utf8") > MAX_RESTORE_BYTES) {
    throw badRequest("Ukuran file restore maksimal 100MB");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw badRequest("File bukan JSON yang valid");
  }
  const payload = validateBackupPayload(parsed);

  // 1. Backup pengaman sebelum menimpa
  const safety = await createBackupFile("pre-restore");
  const prevSnapshot = await buildSnapshot(true);

  const d = db();
  const currentPinHash = await d.get<unknown>(`${NODE.settings}/feature_pin_hash`);
  const nextSettings = { ...(payload.data.settings ?? {}) };
  if (!nextSettings.feature_pin_hash && currentPinHash) {
    nextSettings.feature_pin_hash = currentPinHash;
  }

  const uniques = buildUniqueIndex({
    products: (payload.data.products ?? {}) as Record<string, { sku?: string; barcode?: string; deleted_at?: string | null }>,
    services: (payload.data.services ?? {}) as Record<string, { code?: string; deleted_at?: string | null }>,
    categories: (payload.data.categories ?? {}) as Record<string, { slug?: string }>,
  });

  const updates: Record<string, unknown> = {
    [NODE.settings]: nextSettings,
    [`${NODE.system}/uniques`]: null,
    [`${NODE.system}/metadata/last_restore_at`]: nowISO(),
    ...revisions("settings", ...PUBLIC_NODES),
  };
  for (const n of PUBLIC_NODES) {
    updates[n] = (payload.data[n] as Record<string, unknown>) ?? {};
  }
  for (const [k, v] of Object.entries(uniques)) updates[k] = v;

  try {
    await d.update(updates);
    invalidateCache();
  } catch (e) {
    // Rollback ke snapshot sebelumnya jika penulisan gagal
    try {
      const rb: Record<string, unknown> = { [NODE.settings]: prevSnapshot.data.settings };
      for (const n of PUBLIC_NODES) rb[n] = prevSnapshot.data[n];
      await d.update(rb);
      invalidateCache();
    } catch (rbErr) {
      console.error("[restore] rollback gagal", rbErr);
    }
    throw new AppError(`Restore gagal: ${(e as Error).message}. Data dikembalikan ke kondisi semula.`, 500, "RESTORE_FAILED");
  }

  return {
    safety_backup: safety.filename,
    counts: {
      categories: Object.keys(payload.data.categories ?? {}).length,
      products: Object.keys(payload.data.products ?? {}).length,
      services: Object.keys(payload.data.services ?? {}).length,
      transactions: Object.keys(payload.data.transactions ?? {}).length,
      transaction_items: Object.keys(payload.data.transaction_items ?? {}).length,
      stock_movements: Object.keys(payload.data.stock_movements ?? {}).length,
      capital_expenses: Object.keys(payload.data.capital_expenses ?? {}).length,
    },
  };
}
