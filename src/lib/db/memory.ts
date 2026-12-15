import { cleanUpdates, deepClean, type Db, type Entry, type QueryOpts, type TxResult } from "./types";

/**
 * Database in-memory yang meniru semantik dasar RTDB. HANYA untuk unit/integration test —
 * tidak pernah dipakai sebagai sumber data aplikasi.
 */
export function createMemoryDb(initial: Record<string, unknown> = {}): Db & { dump(): Record<string, unknown> } {
  let root: Record<string, unknown> = structuredClone(initial);
  let counter = 0;

  const parts = (path: string) => path.split("/").filter(Boolean);

  function getAt(path: string): unknown {
    let cur: unknown = root;
    for (const p of parts(path)) {
      if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[p];
      } else return null;
    }
    return cur === undefined ? null : cur;
  }

  function prune(obj: Record<string, unknown>) {
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (v === null || v === undefined) delete obj[k];
      else if (typeof v === "object") {
        prune(v as Record<string, unknown>);
        if (Object.keys(v as object).length === 0) delete obj[k];
      }
    }
  }

  function setAt(path: string, value: unknown) {
    const ps = parts(path);
    if (ps.length === 0) {
      root = (value && typeof value === "object" ? structuredClone(value) : {}) as Record<string, unknown>;
      prune(root);
      return;
    }
    let cur = root;
    for (let i = 0; i < ps.length - 1; i++) {
      const next = cur[ps[i]];
      if (!next || typeof next !== "object") cur[ps[i]] = {};
      cur = cur[ps[i]] as Record<string, unknown>;
    }
    const last = ps[ps.length - 1];
    if (value === null || value === undefined) delete cur[last];
    else cur[last] = structuredClone(value);
    prune(root);
  }

  const childVal = (v: unknown, key: string): unknown =>
    key === "$key" ? undefined : v && typeof v === "object" ? (v as Record<string, unknown>)[key] : undefined;

  const cmp = (a: unknown, b: unknown): number => {
    const rank = (x: unknown) => (x === undefined || x === null ? 0 : typeof x === "boolean" ? 1 : typeof x === "number" ? 2 : 3);
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    if ((a as number | string) < (b as number | string)) return -1;
    if ((a as number | string) > (b as number | string)) return 1;
    return 0;
  };

  return {
    kind: "memory",
    dump: () => structuredClone(root),
    async get<T>(path: string) {
      const v = getAt(path);
      return (v === null ? null : structuredClone(v)) as T | null;
    },
    async query<T>(path: string, opts: QueryOpts) {
      const node = getAt(path);
      if (!node || typeof node !== "object") return [];
      let entries: Entry<T>[] = Object.entries(node as Record<string, T>).map(([key, value]) => ({
        key,
        value: structuredClone(value),
      }));
      const ob = opts.orderBy;
      const val = (e: Entry<T>) => (ob === "$key" || !ob ? e.key : childVal(e.value, ob));
      if (ob) {
        entries.sort((a, b) => cmp(val(a), val(b)) || (a.key < b.key ? -1 : 1));
        if (opts.equalTo !== undefined) entries = entries.filter((e) => val(e) === opts.equalTo);
        if (opts.startAt !== undefined) entries = entries.filter((e) => val(e) !== undefined && cmp(val(e), opts.startAt) >= 0);
        if (opts.endAt !== undefined) entries = entries.filter((e) => val(e) !== undefined && cmp(val(e), opts.endAt) <= 0);
      } else entries.sort((a, b) => (a.key < b.key ? -1 : 1));
      if (opts.limitToFirst !== undefined) entries = entries.slice(0, opts.limitToFirst);
      if (opts.limitToLast !== undefined) entries = entries.slice(-opts.limitToLast);
      return entries;
    },
    async set(path, value) {
      setAt(path, deepClean(value));
    },
    async update(updates) {
      const clean = cleanUpdates(updates);
      // atomik: validasi dulu lalu terapkan
      for (const [p, v] of Object.entries(clean)) setAt(p, v);
    },
    async remove(path) {
      setAt(path, null);
    },
    async transaction<T>(path: string, fn: (cur: T | null) => T | null | undefined): Promise<TxResult<T>> {
      const cur = getAt(path) as T | null;
      const next = fn(cur === null ? null : (structuredClone(cur) as T));
      if (next === undefined) return { committed: false, value: cur };
      setAt(path, deepClean(next));
      return { committed: true, value: next === null ? null : (structuredClone(next) as T) };
    },
    newKey() {
      counter += 1;
      return `-M${Date.now().toString(36)}${counter.toString(36).padStart(4, "0")}`;
    },
  };
}
