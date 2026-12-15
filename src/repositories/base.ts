import "server-only";
import { getDb } from "@/lib/db";
import type { Db } from "@/lib/db/types";

export const NODE = {
  settings: "settings",
  categories: "categories",
  products: "products",
  services: "services",
  stock_movements: "stock_movements",
  transactions: "transactions",
  transaction_items: "transaction_items",
  capital_expenses: "capital_expenses",
  system: "system",
} as const;

export const db = (): Db => getDb();

/** Tambahkan penanda revisi real-time (dibaca klien via onValue) pada update multi-path. */
export function revisions(...nodes: string[]): Record<string, number> {
  const now = Date.now();
  return Object.fromEntries(nodes.map((n) => [`system/revisions/${n}`, now]));
}

/** Ubah map RTDB menjadi array. */
export function values<T>(obj: Record<string, T> | null | undefined): T[] {
  return obj ? Object.values(obj) : [];
}

export function withId<T extends object>(obj: Record<string, T> | null | undefined): (T & { id: string })[] {
  return obj ? Object.entries(obj).map(([id, v]) => ({ ...v, id: (v as { id?: string }).id ?? id })) : [];
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Cache memori sementara (TTL pendek) untuk pembacaan node yang sering dipakai. */
const cache = new Map<string, { at: number; value: unknown }>();
export async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await loader();
  cache.set(key, { at: Date.now(), value });
  return value;
}
export function invalidateCache(...prefixes: string[]) {
  for (const k of [...cache.keys()]) {
    if (prefixes.length === 0 || prefixes.some((p) => k.startsWith(p))) cache.delete(k);
  }
}
