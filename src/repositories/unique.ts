import "server-only";
import { db } from "./base";
import { encodeKey } from "@/utils/common";

export type UniqueKind = "sku" | "barcode" | "slug" | "service_code";

const path = (kind: UniqueKind, value: string) => `system/uniques/${kind}/${encodeKey(value)}`;

/** Reservasi nilai unik secara atomik (runTransaction). Mengembalikan false jika sudah dipakai pemilik lain. */
export async function reserveUnique(kind: UniqueKind, value: string, owner: string): Promise<boolean> {
  if (!value) return true;
  const res = await db().transaction<string>(path(kind, value), (cur) => {
    if (cur === null) return owner;
    if (cur === owner) return cur;
    return undefined;
  });
  return res.committed && res.value === owner;
}

export async function releaseUnique(kind: UniqueKind, value: string | undefined, owner: string): Promise<void> {
  if (!value) return;
  await db().transaction<string>(path(kind, value), (cur) => {
    if (cur === null) return null;
    return cur === owner ? null : cur;
  });
}

export async function uniqueOwner(kind: UniqueKind, value: string): Promise<string | null> {
  return db().get<string>(path(kind, value));
}

/** Bangun ulang indeks keunikan dari data (setelah restore). */
export function buildUniqueIndex(data: {
  products?: Record<string, { sku?: string; barcode?: string; deleted_at?: string | null }>;
  services?: Record<string, { code?: string; deleted_at?: string | null }>;
  categories?: Record<string, { slug?: string }>;
}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, p] of Object.entries(data.products ?? {})) {
    if (p.deleted_at) continue;
    if (p.sku) out[path("sku", p.sku)] = id;
    if (p.barcode) out[path("barcode", p.barcode)] = id;
  }
  for (const [id, s] of Object.entries(data.services ?? {})) {
    if (s.deleted_at) continue;
    if (s.code) out[path("service_code", s.code)] = id;
  }
  for (const [id, c] of Object.entries(data.categories ?? {})) {
    if (c.slug) out[path("slug", c.slug)] = id;
  }
  return out;
}
