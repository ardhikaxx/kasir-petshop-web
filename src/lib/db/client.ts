import { getApp, getApps, initializeApp } from "firebase/app";
import {
  endAt,
  equalTo,
  get,
  getDatabase,
  limitToFirst,
  limitToLast,
  orderByChild,
  orderByKey,
  push,
  query,
  ref,
  remove,
  runTransaction,
  set,
  startAt,
  update,
  type QueryConstraint,
} from "firebase/database";
import { cleanUpdates, deepClean, filterEntriesInMemory, withTimeout, type Db, type Entry, type QueryOpts, type TxResult } from "./types";

/**
 * Adapter Firebase JS SDK yang berjalan di server (Node). Dipakai bila service account belum dikonfigurasi.
 * Memerlukan Security Rules yang mengizinkan akses server — lihat docs/FIREBASE_RULES.md.
 */
export function createClientDb(config: Record<string, string | undefined>): Db {
  const name = "aurora-server";
  const app = getApps().find((a) => a.name === name) ? getApp(name) : initializeApp(config, name);
  const db = getDatabase(app, config.databaseURL);

  return {
    kind: "client",
    async get<T>(path: string) {
      const snap = await withTimeout(get(ref(db, path)));
      return snap.exists() ? (snap.val() as T) : null;
    },
    async query<T>(path: string, o: QueryOpts) {
      const c: QueryConstraint[] = [];
      if (o.orderBy) c.push(o.orderBy === "$key" ? orderByKey() : orderByChild(o.orderBy));
      if (o.equalTo !== undefined) c.push(equalTo(o.equalTo));
      if (o.startAt !== undefined) c.push(startAt(o.startAt));
      if (o.endAt !== undefined) c.push(endAt(o.endAt));
      if (o.limitToFirst !== undefined) c.push(limitToFirst(o.limitToFirst));
      if (o.limitToLast !== undefined) c.push(limitToLast(o.limitToLast));
      try {
        const snap = await withTimeout(get(query(ref(db, path), ...c)));
        const out: Entry<T>[] = [];
        snap.forEach((child) => {
          out.push({ key: child.key as string, value: child.val() as T });
        });
        return out;
      } catch (e) {
        if (/Index not defined/i.test(String(e))) {
          const snap = await withTimeout(get(ref(db, path)));
          return filterEntriesInMemory(snap.exists() ? (snap.val() as Record<string, T>) : null, o);
        }
        throw e;
      }
    },
    async set(path, value) {
      await withTimeout(set(ref(db, path), deepClean(value)));
    },
    async update(updates) {
      await withTimeout(update(ref(db), cleanUpdates(updates)), 60000);
    },
    async remove(path) {
      await withTimeout(remove(ref(db, path)));
    },
    async transaction<T>(path: string, fn: (cur: T | null) => T | null | undefined): Promise<TxResult<T>> {
      const res = await withTimeout(
        runTransaction(ref(db, path), (cur: T | null) => {
          const r = fn(cur === undefined ? null : cur);
          return r === undefined ? undefined : r === null ? null : deepClean(r);
        }),
      );
      return { committed: res.committed, value: res.snapshot.exists() ? (res.snapshot.val() as T) : null };
    },
    newKey(path) {
      return push(ref(db, path)).key as string;
    },
  };
}
