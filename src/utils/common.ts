// Fungsi umum yang aman dipakai di server maupun klien.

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Kunci RTDB tidak boleh memuat . $ # [ ] / */
export function encodeKey(v: string): string {
  return encodeURIComponent(v.trim().toLowerCase()).replace(/\./g, "%2E").replace(/\*/g, "%2A");
}

export function randomToken(bytes = 8): string {
  const arr = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function pickDefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(obj) as (keyof T)[]) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

export function paginate<T>(all: T[], page: number, pageSize: number) {
  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const p = clamp(page || 1, 1, totalPages);
  return { items: all.slice((p - 1) * pageSize, p * pageSize), page: p, pageSize, total, totalPages };
}
