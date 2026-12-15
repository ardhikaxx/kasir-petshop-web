import "server-only";
import bcrypt from "bcryptjs";
import { db, NODE, cached, invalidateCache } from "@/repositories/base";
import { settingsRepo } from "@/repositories/settings";
import { AppError, badRequest } from "@/lib/errors";
import { DEFAULT_PIN } from "@/services/init";
import { encodeKey } from "@/utils/common";

const MAX_ATTEMPTS = Number(process.env.PIN_MAX_ATTEMPTS) || 5;
const LOCKOUT_MS = (Number(process.env.PIN_LOCKOUT_MINUTES) || 15) * 60_000;

interface AttemptRecord {
  count: number;
  locked_until?: number;
  last_at: number;
}

const attemptPath = (client: string) => `${NODE.system}/pin_attempts/${encodeKey(client || "unknown")}`;

export async function getPinVersion(): Promise<string | null> {
  const rec = await cached("settings:pinversion", 3000, () => settingsRepo.getPinRecord());
  return rec?.version ?? null;
}

export interface VerifyResult {
  pin_version: string;
}

/** Verifikasi PIN dengan pembatasan percobaan (anti brute force) berbasis klien. */
export async function verifyPin(pin: string, client: string): Promise<VerifyResult> {
  const path = attemptPath(client);
  const now = Date.now();
  const rec = await db().get<AttemptRecord>(path);
  if (rec?.locked_until && rec.locked_until > now) {
    const mins = Math.ceil((rec.locked_until - now) / 60000);
    throw new AppError(`Terlalu banyak percobaan salah. Coba lagi dalam ${mins} menit.`, 429, "PIN_LOCKED_OUT", {
      retry_after_seconds: Math.ceil((rec.locked_until - now) / 1000),
    });
  }

  const pinRec = await settingsRepo.getPinRecord();
  const ok = pinRec ? await bcrypt.compare(pin, pinRec.hash) : false;
  if (!ok || !pinRec) {
    const res = await db().transaction<AttemptRecord>(path, (cur) => {
      const expired = cur?.locked_until && cur.locked_until <= now;
      const count = (expired ? 0 : (cur?.count ?? 0)) + 1;
      return { count, last_at: now, ...(count >= MAX_ATTEMPTS ? { locked_until: now + LOCKOUT_MS } : {}) };
    });
    const count = res.value?.count ?? 1;
    if (count >= MAX_ATTEMPTS) {
      throw new AppError(`Terlalu banyak percobaan salah. Fitur terkunci selama ${Math.round(LOCKOUT_MS / 60000)} menit.`, 429, "PIN_LOCKED_OUT", {
        retry_after_seconds: Math.round(LOCKOUT_MS / 1000),
      });
    }
    throw new AppError("PIN salah. Silakan coba lagi.", 401, "PIN_INVALID", { remaining_attempts: MAX_ATTEMPTS - count });
  }
  if (rec) await db().remove(path);
  return { pin_version: pinRec.version };
}

export async function changePin(current: string, next: string, client: string): Promise<string> {
  await verifyPin(current, client);
  if (current === next) throw badRequest("PIN baru harus berbeda dari PIN saat ini");
  const hash = await bcrypt.hash(next, 10);
  const version = await settingsRepo.setPinHash(hash);
  invalidateCache("settings");
  return version;
}

/** Kembalikan PIN ke default. Mengubah versi PIN sehingga seluruh sesi terbuka menjadi tidak valid. */
export async function resetPinToDefault(): Promise<string> {
  const hash = await bcrypt.hash(DEFAULT_PIN, 10);
  const version = await settingsRepo.setPinHash(hash);
  await db().remove(`${NODE.system}/pin_attempts`);
  invalidateCache("settings");
  return version;
}
