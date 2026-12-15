export interface QueryOpts {
  /** Nama child untuk orderByChild, atau '$key'. */
  orderBy?: string;
  equalTo?: string | number | boolean;
  startAt?: string | number;
  endAt?: string | number;
  limitToFirst?: number;
  limitToLast?: number;
}

export interface Entry<T> {
  key: string;
  value: T;
}

export interface TxResult<T> {
  committed: boolean;
  value: T | null;
}

/**
 * Abstraksi akses Firebase Realtime Database di sisi server.
 * Implementasi: admin (service account), client (Firebase JS SDK dari Node), memory (khusus test).
 *
 * Aturan runTransaction: fungsi update harus mengembalikan `cur` (null) bila data belum ter-cache,
 * agar SDK mengulang dengan data server. Kembalikan `undefined` untuk membatalkan.
 */
export interface Db {
  readonly kind: "admin" | "client" | "memory";
  get<T = unknown>(path: string): Promise<T | null>;
  query<T = unknown>(path: string, opts: QueryOpts): Promise<Entry<T>[]>;
  set(path: string, value: unknown): Promise<void>;
  /** Multi-path atomic update dari root. Nilai null menghapus path. */
  update(updates: Record<string, unknown>): Promise<void>;
  remove(path: string): Promise<void>;
  transaction<T = unknown>(path: string, fn: (cur: T | null) => T | null | undefined): Promise<TxResult<T>>;
  newKey(path: string): string;
}

/** Hapus nilai undefined secara rekursif (RTDB menolak undefined). */
export function deepClean<T>(v: T): T {
  if (v === undefined) return null as T;
  if (Array.isArray(v)) return v.map((x) => deepClean(x)) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val !== undefined) out[k] = deepClean(val);
    }
    return out as T;
  }
  return v;
}

export function cleanUpdates(updates: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined) out[k] = deepClean(v);
  }
  return out;
}

export function withTimeout<T>(p: Promise<T>, ms = 20000, label = "database"): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, rej) => {
    t = setTimeout(() => rej(new Error(`Timeout: ${label} tidak merespons dalam ${ms}ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(t)) as Promise<T>;
}

/**
 * Filter & urutkan di memori saat Firebase RTDB menolak query karena `.indexOn` belum ditambahkan di Rules.
 */
export function filterEntriesInMemory<T>(node: Record<string, T> | null, opts: QueryOpts): Entry<T>[] {
  if (!node || typeof node !== "object") return [];
  let entries: Entry<T>[] = Object.entries(node).map(([key, value]) => ({ key, value }));
  const ob = opts.orderBy;
  const val = (e: Entry<T>): unknown =>
    ob === "$key" || !ob ? e.key : e.value && typeof e.value === "object" ? (e.value as Record<string, unknown>)[ob] : undefined;
  const cmp = (a: unknown, b: unknown): number => {
    const rank = (x: unknown) => (x === undefined || x === null ? 0 : typeof x === "boolean" ? 1 : typeof x === "number" ? 2 : 3);
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if ((a as number | string) < (b as number | string)) return -1;
    if ((a as number | string) > (b as number | string)) return 1;
    return 0;
  };
  if (ob) {
    entries.sort((a, b) => cmp(val(a), val(b)) || (a.key < b.key ? -1 : 1));
    if (opts.equalTo !== undefined) entries = entries.filter((e) => val(e) === opts.equalTo);
    if (opts.startAt !== undefined) entries = entries.filter((e) => val(e) !== undefined && cmp(val(e), opts.startAt) >= 0);
    if (opts.endAt !== undefined) entries = entries.filter((e) => val(e) !== undefined && cmp(val(e), opts.endAt) <= 0);
  } else {
    entries.sort((a, b) => (a.key < b.key ? -1 : 1));
  }
  if (opts.limitToFirst !== undefined) entries = entries.slice(0, opts.limitToFirst);
  if (opts.limitToLast !== undefined) entries = entries.slice(-opts.limitToLast);
  return entries;
}
