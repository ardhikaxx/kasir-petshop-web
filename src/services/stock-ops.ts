import "server-only";
import { db, NODE } from "@/repositories/base";
import { AppError, notFound } from "@/lib/errors";
import { nowISO } from "@/utils/date";
import type { Product } from "@/types";

/** Marker operasi yang sudah diterapkan pada sebuah produk (menjamin idempotensi perubahan stok). */
interface AppliedOp {
  before: number;
  after: number;
  at: string;
}
type StoredProduct = Product & { applied_ops?: Record<string, AppliedOp> };

export interface StockMutation {
  /** Perubahan stok relatif (+/-). */
  stockDelta?: number;
  /** Atau set stok absolut. */
  setStock?: number;
  /** Perubahan field lain pada produk (mis. cost_price). */
  patch?: Partial<Product>;
  /** Tolak operasi dengan pesan ini. */
  error?: string;
  /** Tidak melakukan perubahan apa pun (tetap menandai operasi sebagai sudah diproses). */
  noop?: boolean;
}

export interface ProductOpResult {
  before: number;
  after: number;
  product: Product;
  replayed: boolean;
}

const MAX_MARKERS = 80;

export function safeKey(s: string): string {
  return s.replace(/[.#$/[\]]/g, "_");
}

/**
 * Terapkan perubahan pada satu produk secara atomik dengan runTransaction.
 * Operasi bersifat idempoten berdasarkan `opKey`: pemanggilan ulang tidak mengubah stok lagi.
 */
export async function applyProductOp(
  productId: string,
  opKey: string,
  mutate: (p: Product) => StockMutation,
): Promise<ProductOpResult> {
  const key = safeKey(opKey);
  let rejection: string | undefined;
  let replayed = false;

  const res = await db().transaction<StoredProduct>(`${NODE.products}/${productId}`, (cur) => {
    rejection = undefined;
    replayed = false;
    if (cur === null) return null; // belum ter-cache / tidak ada: biarkan SDK mengulang dengan data server
    const markers = cur.applied_ops ?? {};
    if (markers[key]) {
      replayed = true;
      return cur;
    }
    const before = Number(cur.stock) || 0;
    const m = mutate(cur);
    if (m.error) {
      rejection = m.error;
      return undefined;
    }
    let after = before;
    if (m.setStock !== undefined) after = m.setStock;
    else if (m.stockDelta !== undefined) after = before + m.stockDelta;
    if (!Number.isInteger(after) || after < 0) {
      rejection = "Stok tidak boleh negatif";
      return undefined;
    }
    const at = nowISO();
    // pangkas marker lama agar node tidak membengkak
    const keep = Object.entries(markers)
      .sort((a, b) => (a[1].at < b[1].at ? 1 : -1))
      .slice(0, MAX_MARKERS - 1);
    const next: StoredProduct = {
      ...cur,
      ...(m.noop ? {} : m.patch),
      stock: after,
      updated_at: m.noop ? cur.updated_at : at,
      applied_ops: { ...Object.fromEntries(keep), [key]: { before, after, at } },
    };
    return next;
  });

  if (!res.committed) {
    if (rejection) throw new AppError(rejection, 409, "STOCK_CONFLICT");
    throw new AppError("Data produk sedang berubah. Coba lagi.", 409, "CONFLICT");
  }
  if (res.value === null) throw notFound("Produk");
  const marker = res.value.applied_ops?.[key];
  if (!marker) throw new AppError("Operasi stok gagal diproses", 500, "OP_FAILED");
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { applied_ops, ...product } = res.value;
  return { before: marker.before, after: marker.after, product: product as Product, replayed };
}

/* ------------------------------------------------------------------ */
/* Journal operasi tertunda: dasar mekanisme pemulihan (recovery)      */
/* ------------------------------------------------------------------ */

export interface PendingOp {
  kind: "checkout" | "void" | "stock_in" | "adjust" | "product_edit";
  payload: Record<string, unknown>;
  at: number; // epoch ms
}

export const pendingPath = (id: string) => `${NODE.system}/pending/${safeKey(id)}`;

export async function writePending(id: string, kind: PendingOp["kind"], payload: Record<string, unknown>) {
  await db().set(pendingPath(id), { kind, payload, at: Date.now() } satisfies PendingOp);
}
