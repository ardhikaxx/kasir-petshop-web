import "server-only";
import bcrypt from "bcryptjs";
import { db, NODE, revisions } from "@/repositories/base";
import { DEFAULT_SETTINGS } from "@/repositories/settings";
import { categoryRepo } from "@/repositories/catalog";
import { buildUniqueIndex } from "@/repositories/unique";
import { nowISO } from "@/utils/date";
import { encodeKey } from "@/utils/common";
import type { CategoryType } from "@/types";

export const SCHEMA_VERSION = 1;
export const APP_NAME = "AURORA VETCARE";
export const DEFAULT_PIN = process.env.PIN_DEFAULT && /^\d{4}$/.test(process.env.PIN_DEFAULT) ? process.env.PIN_DEFAULT : "2121";

export const DEFAULT_CATEGORIES: { name: string; slug: string; type: CategoryType; description: string }[] = [
  { name: "Makanan", slug: "makanan", type: "product", description: "Produk makanan hewan peliharaan" },
  { name: "Obat / Vitamin", slug: "obat-vitamin", type: "product", description: "Obat dan vitamin untuk hewan" },
  { name: "Pasir", slug: "pasir", type: "product", description: "Pasir kotak kucing dan absorber" },
  { name: "Aksesori", slug: "aksesori", type: "product", description: "Aksesori hewan peliharaan" },
  { name: "Mainan", slug: "mainan", type: "product", description: "Mainan hewan peliharaan" },
  { name: "Kandang", slug: "kandang", type: "product", description: "Kandang dan tempat tidur hewan" },
  { name: "Perlengkapan", slug: "perlengkapan", type: "product", description: "Perlengkapan mobilitas dan perawatan" },
  { name: "Snack / Treat", slug: "snack-treat", type: "product", description: "Makanan ringan dan snack untuk hewan" },
  { name: "Kebersihan & Sanitasi", slug: "kebersihan-sanitasi", type: "product", description: "Produk kebersihan, pembersih kandang, dan sanitasi" },
  { name: "Lainnya (Produk)", slug: "lainnya-produk", type: "product", description: "Produk lain yang tidak termasuk kategori di atas" },
  { name: "Grooming", slug: "grooming", type: "service", description: "Layanan grooming dan perawatan rambut hewan" },
  { name: "Kesehatan / Konsultasi", slug: "kesehatan-konsultasi", type: "service", description: "Konsultasi kesehatan dan pemeriksaan hewan" },
  { name: "Tindakan", slug: "tindakan", type: "service", description: "Layanan tindakan medis atau prosedur medis hewan" },
  { name: "Operasi", slug: "operasi", type: "service", description: "Layanan operasi bedah hewan peliharaan" },
  { name: "Kontrol", slug: "kontrol", type: "service", description: "Layanan kontrol / pemeriksaan rutin pasca perawatan" },
];

export interface InitReport {
  settings_created: string[];
  categories_created: number;
  metadata_created: boolean;
}

/**
 * Inisialisasi data awal. Idempotent: hanya mengisi yang belum ada, tidak pernah menimpa data yang sudah ada.
 */
export async function initializeDatabase(): Promise<InitReport> {
  const d = db();
  const now = nowISO();
  const report: InitReport = { settings_created: [], categories_created: 0, metadata_created: false };

  // Settings (hanya key yang belum ada)
  const existing = (await d.get<Record<string, { value: string }>>(NODE.settings)) ?? {};
  const updates: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    if (existing[key]) continue;
    const v = key === "feature_pin_hash" ? await bcrypt.hash(DEFAULT_PIN, 10) : value;
    updates[`${NODE.settings}/${key}`] = { key, value: v, created_at: now, updated_at: now };
    report.settings_created.push(key);
  }

  // Kategori awal: tambahkan default yang belum ada (berdasarkan slug, idempotent)
  const existingCategories = await categoryRepo.all();
  const existingSlugs = new Set(existingCategories.map((c) => c.slug));
  const seededSlugs: Record<string, string> = {};
  for (const c of DEFAULT_CATEGORIES) {
    if (existingSlugs.has(c.slug)) continue;
    const id = d.newKey(NODE.categories);
    updates[`${NODE.categories}/${id}`] = { id, ...c, created_at: now, updated_at: now };
    seededSlugs[`system/uniques/slug/${encodeKey(c.slug)}`] = id;
    report.categories_created += 1;
  }

  // Metadata & counters
  const meta = await d.get(`${NODE.system}/metadata`);
  if (!meta) {
    updates[`${NODE.system}/metadata`] = {
      app: APP_NAME,
      schema_version: SCHEMA_VERSION,
      initialized_at: now,
      timezone: "Asia/Jakarta",
    };
    report.metadata_created = true;
  }

  // Indeks keunikan (SKU, barcode, kode layanan, slug): bangun dari data yang ada bila belum tersedia
  const uniques = await d.query(`${NODE.system}/uniques`, { limitToFirst: 1 });
  if (uniques.length === 0) {
    const [products, services, categories] = await Promise.all([
      d.get<Record<string, never>>(NODE.products),
      d.get<Record<string, never>>(NODE.services),
      d.get<Record<string, never>>(NODE.categories),
    ]);
    const idx = buildUniqueIndex({ products: products ?? {}, services: services ?? {}, categories: categories ?? {} });
    for (const [p, v] of Object.entries(idx)) updates[p] = v;
  }
  Object.assign(updates, seededSlugs);

  if (Object.keys(updates).length > 0) {
    Object.assign(updates, revisions("settings", "categories"));
    await d.update(updates);
  }
  return report;
}

const g = globalThis as unknown as { __auroraInit?: Promise<InitReport | null> };

/** Dipanggil oleh route handler: inisialisasi sekali per proses (idempotent). */
export function ensureInitialized(): Promise<InitReport | null> {
  if (!g.__auroraInit) {
    g.__auroraInit = initializeDatabase().catch((e) => {
      g.__auroraInit = undefined;
      throw e;
    });
  }
  return g.__auroraInit;
}

export function resetInitCache() {
  g.__auroraInit = undefined;
}
