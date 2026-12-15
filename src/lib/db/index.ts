import "server-only";
import type { Db } from "./types";
import { createMemoryDb } from "./memory";
import { createAdminDb } from "./admin";
import { createClientDb } from "./client";

const g = globalThis as unknown as { __auroraDb?: Db; __auroraDbVer?: number };
const DB_ADAPTER_VER = 2;

/** Untuk test: suntikkan database (in-memory). */
export function setDb(db: Db | undefined) {
  g.__auroraDb = db;
  g.__auroraDbVer = DB_ADAPTER_VER;
}

export function resetMemoryDb(initial: Record<string, unknown> = {}) {
  const db = createMemoryDb(initial);
  g.__auroraDb = db;
  g.__auroraDbVer = DB_ADAPTER_VER;
  return db;
}

/** Singleton akses database server. Admin SDK bila service account tersedia, selain itu Firebase JS SDK. */
export function getDb(): Db {
  if (g.__auroraDb && g.__auroraDbVer === DB_ADAPTER_VER) return g.__auroraDb;
  const url = process.env.FIREBASE_ADMIN_DATABASE_URL || process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  if (!url) throw new Error("FIREBASE_ADMIN_DATABASE_URL / NEXT_PUBLIC_FIREBASE_DATABASE_URL belum dikonfigurasi");
  const sa = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  g.__auroraDb = sa
    ? createAdminDb(sa, url)
    : createClientDb({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
        databaseURL: url,
      });
  g.__auroraDbVer = DB_ADAPTER_VER;
  return g.__auroraDb;
}
