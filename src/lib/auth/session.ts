import { createHmac, timingSafeEqual } from "node:crypto";
import type { FeatureKey } from "@/types";
import { FEATURES } from "@/types";
import { SESSION_COOKIE } from "./features";

/** Isi sesi. `pin_unlocked_feature` hanya menyimpan SATU fitur aktif. */
export interface SessionData {
  pin_unlocked_feature: FeatureKey | null;
  /** versi PIN (updated_at hash) — berubah saat PIN diganti/direset sehingga semua sesi lama tidak valid */
  pv: string;
  /** aktivitas terakhir (epoch ms) untuk auto-lock */
  at: number;
}

export const AUTO_LOCK_MS = (Number(process.env.AUTO_LOCK_MINUTES) || 5) * 60_000;
export const SESSION_MAX_AGE = parseInt(process.env.SESSION_COOKIE_MAX_AGE ?? "", 10) || 8 * 3600;
export { SESSION_COOKIE };

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET wajib diatur (minimal 16 karakter) pada production");
    return "dev-only-insecure-secret-change-me";
  }
  return s;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

export function encodeSession(data: SessionData): string {
  const body = b64(JSON.stringify(data));
  return `${body}.${sign(body)}`;
}

export function decodeSession(token: string | undefined | null): SessionData | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionData;
    if (typeof d.at !== "number" || typeof d.pv !== "string") return null;
    if (d.pin_unlocked_feature !== null && !FEATURES.includes(d.pin_unlocked_feature)) return null;
    return d;
  } catch {
    return null;
  }
}

export const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE,
});

/** Sesi dianggap membuka `feature` hanya bila fitur cocok, belum idle melebihi batas, dan versi PIN sama. */
export function isUnlocked(session: SessionData | null, feature: FeatureKey, pinVersion: string | null, now = Date.now()): boolean {
  if (!session || !pinVersion) return false;
  return session.pin_unlocked_feature === feature && session.pv === pinVersion && now - session.at <= AUTO_LOCK_MS;
}
