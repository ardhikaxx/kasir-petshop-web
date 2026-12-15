"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getDatabase, onValue, ref, type Database, type Unsubscribe } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
};

const g = globalThis as unknown as { __auroraClientApp?: FirebaseApp; __auroraClientDb?: Database };

/** Singleton Firebase App agar tidak diinisialisasi ulang saat hot reload Next.js. */
export function getFirebaseApp(): FirebaseApp {
  if (g.__auroraClientApp) return g.__auroraClientApp;
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  g.__auroraClientApp = app;
  return app;
}

/** Singleton Firebase Realtime Database untuk sinkronisasi real-time di browser. */
export function getFirebaseDb(): Database {
  if (g.__auroraClientDb) return g.__auroraClientDb;
  const db = getDatabase(getFirebaseApp(), firebaseConfig.databaseURL);
  g.__auroraClientDb = db;
  return db;
}

/** Pantau status koneksi Firebase (.info/connected). */
export function subscribeConnection(cb: (connected: boolean) => void): Unsubscribe {
  try {
    const db = getFirebaseDb();
    return onValue(ref(db, ".info/connected"), (snap) => cb(Boolean(snap.val())), () => cb(false));
  } catch {
    cb(false);
    return () => undefined;
  }
}

/** Pantau perubahan revisi node tertentu secara real-time untuk memicu refresh data dari server. */
export function subscribeRevisions(nodes: string[], onChange: () => void): Unsubscribe {
  try {
    const db = getFirebaseDb();
    let first = true;
    const unsubs = nodes.map((node) =>
      onValue(
        ref(db, `system/revisions/${node}`),
        () => {
          if (first) return;
          onChange();
        },
        () => undefined,
      ),
    );
    setTimeout(() => {
      first = false;
    }, 300);
    return () => unsubs.forEach((u) => u());
  } catch {
    return () => undefined;
  }
}
