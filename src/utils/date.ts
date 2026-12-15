// Utilitas tanggal & waktu: seluruh tampilan memakai zona waktu Asia/Jakarta (WIB, UTC+7, tanpa DST).

export const TIMEZONE = "Asia/Jakarta";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function nowISO(): string {
  return new Date().toISOString();
}

const pad = (n: number, l = 2) => String(n).padStart(l, "0");

/** Komponen tanggal/jam dalam WIB. */
export function wibParts(input: string | number | Date) {
  const d = new Date(new Date(input).getTime() + WIB_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
    weekday: d.getUTCDay(), // 0 = Minggu
  };
}

/** 'YYYY-MM-DD' berdasarkan WIB. */
export function wibDateKey(input: string | number | Date = new Date()): string {
  const p = wibParts(input);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function todayKey(): string {
  return wibDateKey(new Date());
}

/** Awal hari (00:00:00.000 WIB) sebagai ISO UTC. */
export function dayStartISO(key: string): string {
  return new Date(`${key}T00:00:00.000+07:00`).toISOString();
}

/** Akhir hari (23:59:59.999 WIB) sebagai ISO UTC. */
export function dayEndISO(key: string): string {
  return new Date(`${key}T23:59:59.999+07:00`).toISOString();
}

export function isValidDateKey(key: unknown): key is string {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = new Date(`${key}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(key);
}

export function addDaysKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Senin sebagai awal minggu. */
export function weekStartKey(key: string = todayKey()): string {
  const d = new Date(`${key}T00:00:00.000Z`);
  const dow = d.getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDaysKey(key, diff);
}

export function monthStartKey(key: string = todayKey()): string {
  return `${key.slice(0, 8)}01`;
}

export function enumerateDays(from: string, to: string, max = 400): string[] {
  const out: string[] = [];
  let cur = from;
  while (cur <= to && out.length < max) {
    out.push(cur);
    cur = addDaysKey(cur, 1);
  }
  return out;
}

/** ISO UTC untuk tanggal pengeluaran yang dipilih pengguna (YYYY-MM-DD). Hari ini → waktu sekarang, lainnya → 12:00 WIB. */
export function dateKeyToISO(key: string): string {
  if (key === todayKey()) return nowISO();
  return new Date(`${key}T12:00:00.000+07:00`).toISOString();
}

export function formatDateTimeWIB(input: string | number | Date): string {
  const p = wibParts(input);
  return `${pad(p.day)}/${pad(p.month)}/${p.year} ${pad(p.hour)}:${pad(p.minute)}`;
}

export function formatDateWIB(input: string | number | Date): string {
  const p = wibParts(input);
  return `${pad(p.day)}/${pad(p.month)}/${p.year}`;
}

export function formatTimeWIB(input: string | number | Date): string {
  const p = wibParts(input);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

const DAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatLongDateWIB(input: string | number | Date = new Date()): string {
  const p = wibParts(input);
  return `${DAYS_ID[p.weekday]}, ${p.day} ${MONTHS_ID[p.month - 1]} ${p.year}`;
}

/** Tanggal pendek untuk sumbu grafik: '05 Des'. */
export function formatShortDayKey(key: string): string {
  const [, m, d] = key.split("-").map(Number);
  return `${pad(d)} ${MONTHS_ID[m - 1].slice(0, 3)}`;
}

/** Untuk nomor transaksi: YYYYMMDD berdasarkan WIB. */
export function compactDateKey(input: string | number | Date = new Date()): string {
  return wibDateKey(input).replaceAll("-", "");
}
