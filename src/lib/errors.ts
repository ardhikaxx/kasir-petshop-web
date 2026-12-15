import { ZodError } from "zod";
import type { ApiError, FeatureKey } from "@/types";

export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "BAD_REQUEST",
    public details?: unknown,
    public feature?: FeatureKey,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what = "Data") => new AppError(`${what} tidak ditemukan`, 404, "NOT_FOUND");
export const conflict = (msg: string, code = "CONFLICT") => new AppError(msg, 409, code);
export const badRequest = (msg: string, details?: unknown) => new AppError(msg, 400, "VALIDATION", details);
export const locked = (feature: FeatureKey) =>
  new AppError("Fitur ini terkunci. Masukkan PIN untuk membuka.", 423, "LOCKED", undefined, feature);

/** Ubah error apa pun menjadi respons JSON yang ramah kasir; detail teknis hanya ke log server. */
export function toErrorBody(e: unknown): { status: number; body: ApiError } {
  if (e instanceof AppError) {
    return {
      status: e.status,
      body: { error: e.message, code: e.code, feature: e.feature, details: e.details },
    };
  }
  if (e instanceof ZodError) {
    const first = e.issues[0];
    const field = first?.path?.length ? `${first.path.join(".")}: ` : "";
    return {
      status: 400,
      body: { error: `${field}${first?.message ?? "Data tidak valid"}`, code: "VALIDATION", details: e.issues },
    };
  }
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[server-error]", e);
  if (/permission[_ ]denied/i.test(msg)) {
    return {
      status: 503,
      body: {
        error: "Akses ke database ditolak. Periksa konfigurasi Firebase Security Rules / service account.",
        code: "PERMISSION_DENIED",
      },
    };
  }
  if (/timeout|timed out/i.test(msg)) {
    return { status: 504, body: { error: "Koneksi ke database terlalu lama. Coba lagi.", code: "TIMEOUT" } };
  }
  if (/network|offline|ENOTFOUND|ECONN|disconnected/i.test(msg)) {
    return { status: 503, body: { error: "Tidak dapat terhubung ke database. Periksa koneksi internet.", code: "OFFLINE" } };
  }
  return { status: 500, body: { error: "Terjadi kesalahan pada server. Silakan coba lagi.", code: "INTERNAL" } };
}
