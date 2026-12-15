import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";
import { cleanUpdates, deepClean, filterEntriesInMemory, withTimeout, type Db, type Entry, type QueryOpts, type TxResult } from "./types";

/** Adapter Firebase Admin SDK (service account) — mode produksi yang direkomendasikan. */
export function createAdminDb(serviceAccountJson: string, databaseURL: string): Db {
  const sa = JSON.parse(serviceAccountJson);
  if (typeof sa.private_key === "string") sa.private_key = sa.private_key.replace(/\\n/g, "\n");
  const app = getApps().find((a) => a.name === "aurora-admin")
    ? getApp("aurora-admin")
    : initializeApp({ credential: cert(sa), databaseURL }, "aurora-admin");
  const db = getDatabase(app);

  return {
    kind: "admin",
    async get<T>(path: string) {
      const snap = await withTimeout(db.ref(path).get());
      return snap.exists() ? (snap.val() as T) : null;
    },
    async query<T>(path: string, o: QueryOpts) {
      let q: ReturnType<typeof db.ref> | ReturnType<ReturnType<typeof db.ref>["orderByChild"]> = db.ref(path);
      if (o.orderBy) q = o.orderBy === "$key" ? db.ref(path).orderByKey() : db.ref(path).orderByChild(o.orderBy);
      if (o.equalTo !== undefined) q = (q as ReturnType<typeof db.ref>).equalTo(o.equalTo);
      if (o.startAt !== undefined) q = (q as ReturnType<typeof db.ref>).startAt(o.startAt);
      if (o.endAt !== undefined) q = (q as ReturnType<typeof db.ref>).endAt(o.endAt);
      if (o.limitToFirst !== undefined) q = (q as ReturnType<typeof db.ref>).limitToFirst(o.limitToFirst);
      if (o.limitToLast !== undefined) q = (q as ReturnType<typeof db.ref>).limitToLast(o.limitToLast);
      try {
        const snap = await withTimeout((q as ReturnType<typeof db.ref>).get());
        const out: Entry<T>[] = [];
        snap.forEach((c) => {
          out.push({ key: c.key as string, value: c.val() as T });
          return false;
        });
        return out;
      } catch (e) {
        if (/Index not defined/i.test(String(e))) {
          const snap = await withTimeout(db.ref(path).get());
          return filterEntriesInMemory(snap.exists() ? (snap.val() as Record<string, T>) : null, o);
        }
        throw e;
      }
    },
    async set(path, value) {
      await withTimeout(db.ref(path).set(deepClean(value)));
    },
    async update(updates) {
      await withTimeout(db.ref().update(cleanUpdates(updates)), 60000);
    },
    async remove(path) {
      await withTimeout(db.ref(path).remove());
    },
    async transaction<T>(path: string, fn: (cur: T | null) => T | null | undefined): Promise<TxResult<T>> {
      const res = await withTimeout(
        db.ref(path).transaction((cur: T | null) => {
          const r = fn(cur === undefined ? null : cur);
          return r === undefined ? undefined : r === null ? null : deepClean(r);
        }),
      );
      return { committed: res.committed, value: res.snapshot.exists() ? (res.snapshot.val() as T) : null };
    },
    newKey(path) {
      return db.ref(path).push().key as string;
    },
  };
}
