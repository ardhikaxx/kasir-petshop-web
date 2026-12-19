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
const ARCHIVE_META_NODE = "backup_archive_meta";
const ARCHIVE_DATA_NODE = "backup_archives";
const MAX_CLOUD_BACKUPS = 10;
const MAX_CLOUD_ARCHIVE_BYTES = 8 * 1024 * 1024; // 8MB batas aman tulis arsip RTDB

export type BackupStorageMode = "local" | "cloud";

export interface BackupFileEntry {
  filename: string;
  size: number;
  created_at: string;
}

interface CloudArchiveRecord extends BackupFileEntry {
  json: string;
}

const isReadOnlyFsError = (err: unknown): boolean => {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  return code === "EROFS" || code === "EACCES" || code === "EPERM";
};

const shouldUseCloudArchives = (): boolean =>
  Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NETLIFY) || db().kind === "memory";

const archiveKey = (filename: string): string => filename.replaceAll(".", "_");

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

async function saveCloudBackup(
  filename: string,
  json: string,
  size: number,
  created_at: string,
  counts: Record<string, number>,
): Promise<{ filename: string; size: number; counts: Record<string, number>; created_at: string; storage: BackupStorageMode }> {
  if (size > MAX_CLOUD_ARCHIVE_BYTES) {
    throw badRequest("Ukuran backup melebihi batas arsip cloud (8MB). Gunakan tombol Ekspor JSON Lengkap untuk mengunduh langsung ke perangkat Anda.");
  }
  const d = db();
  const key = archiveKey(filename);
  const meta: BackupFileEntry = { filename, size, created_at };
  const record: CloudArchiveRecord = { ...meta, json };
  await d.update({
    [`${ARCHIVE_META_NODE}/${key}`]: meta,
    [`${ARCHIVE_DATA_NODE}/${key}`]: record,
  });

  // Pangkas arsip cloud lama di luar batas retensi agar penyimpanan RTDB tetap ringan
  const allMeta = (await d.get<Record<string, BackupFileEntry>>(ARCHIVE_META_NODE)) ?? {};
  const sorted = Object.entries(allMeta).sort((a, b) => b[1].created_at.localeCompare(a[1].created_at));
  if (sorted.length > MAX_CLOUD_BACKUPS) {
    const pruneUpdates: Record<string, null> = {};
    for (const [oldKey] of sorted.slice(MAX_CLOUD_BACKUPS)) {
      pruneUpdates[`${ARCHIVE_META_NODE}/${oldKey}`] = null;
      pruneUpdates[`${ARCHIVE_DATA_NODE}/${oldKey}`] = null;
    }
    await d.update(pruneUpdates);
  }

  return { filename, size, counts, created_at, storage: "cloud" };
}

async function listCloudBackupFiles(): Promise<BackupFileEntry[]> {
  const allMeta = (await db().get<Record<string, BackupFileEntry>>(ARCHIVE_META_NODE)) ?? {};
  return Object.values(allMeta)
    .filter((f) => f && typeof f.filename === "string")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

async function readCloudBackupFile(filename: string): Promise<Buffer | null> {
  const rec = await db().get<CloudArchiveRecord>(`${ARCHIVE_DATA_NODE}/${archiveKey(filename)}`);
  if (!rec?.json) return null;
  return Buffer.from(rec.json, "utf8");
}

export async function createBackupFile(
  prefix = "backup",
): Promise<{ filename: string; size: number; counts: Record<string, number>; created_at: string; storage: BackupStorageMode }> {
  const snapshot = await buildSnapshot(false);
  const filename = `${prefix}-${timestampForFile()}.json`;
  const json = JSON.stringify(snapshot, null, 2);
  const size = Buffer.byteLength(json, "utf8");

  if (shouldUseCloudArchives()) {
    return saveCloudBackup(filename, json, size, snapshot.created_at, snapshot.counts);
  }

  try {
    await mkdir(BACKUP_DIR, { recursive: true });
    await writeFile(path.join(BACKUP_DIR, filename), json, "utf8");
    return { filename, size, counts: snapshot.counts, created_at: snapshot.created_at, storage: "local" };
  } catch (err) {
    if (isReadOnlyFsError(err)) {
      return saveCloudBackup(filename, json, size, snapshot.created_at, snapshot.counts);
    }
    throw err;
  }
}

export async function listBackupFilesWithStorage(): Promise<{ files: BackupFileEntry[]; storage: BackupStorageMode }> {
  if (shouldUseCloudArchives()) {
    return { files: await listCloudBackupFiles(), storage: "cloud" };
  }

  try {
    const files = await readdir(BACKUP_DIR);
    const out: BackupFileEntry[] = [];
    for (const f of files) {
      if (!f.endsWith(".json")) continue;
      const st = await stat(path.join(BACKUP_DIR, f));
      out.push({ filename: f, size: st.size, created_at: st.mtime.toISOString() });
    }
    return { files: out.sort((a, b) => b.created_at.localeCompare(a.created_at)), storage: "local" };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (code === "ENOENT") return { files: [], storage: "local" };
    if (isReadOnlyFsError(err)) return { files: await listCloudBackupFiles(), storage: "cloud" };
    throw err;
  }
}

export async function listBackupFiles(): Promise<BackupFileEntry[]> {
  return (await listBackupFilesWithStorage()).files;
}

export async function readBackupFile(filename: string): Promise<Buffer> {
  if (!/^[a-zA-Z0-9._-]+\.json$/.test(filename)) throw badRequest("Nama file backup tidak valid");

  if (shouldUseCloudArchives()) {
    const cloudBuf = await readCloudBackupFile(filename);
    if (cloudBuf) return cloudBuf;
    throw notFound("File backup");
  }

  try {
    return await readFile(path.join(BACKUP_DIR, filename));
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (code === "ENOENT" || isReadOnlyFsError(err)) {
      const cloudBuf = await readCloudBackupFile(filename);
      if (cloudBuf) return cloudBuf;
      throw notFound("File backup");
    }
    throw err;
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

  // 1. Backup pengaman sebelum menimpa (fallback aman bila snapshot terlalu besar untuk arsip cloud)
  let safetyFilename = "";
  try {
    const safety = await createBackupFile("pre-restore");
    safetyFilename = safety.filename;
  } catch (err) {
    if (!(err instanceof AppError && err.status === 400)) throw err;
  }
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
    safety_backup: safetyFilename,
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
