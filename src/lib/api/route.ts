import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { AppError, badRequest, locked, toErrorBody } from "@/lib/errors";
import { cookieOptions, decodeSession, encodeSession, isUnlocked, SESSION_COOKIE, type SessionData } from "@/lib/auth/session";
import { getPinVersion } from "@/services/pin";
import { ensureInitialized } from "@/services/init";
import type { FeatureKey } from "@/types";

export interface RouteCtx {
  req: NextRequest;
  params: Record<string, string>;
  /** Terisi bila route dilindungi fitur dan PIN sudah dibuka */
  session: SessionData | null;
  /** Atur cookie sesi pada respons akhir (mis. setelah verifikasi PIN) */
  setSession: (s: SessionData | null) => void;
  client: string;
}

type Handler = (ctx: RouteCtx) => Promise<unknown>;

export function clientId(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return xff || req.headers.get("x-real-ip") || "local";
}

/** Proteksi CSRF untuk request mutasi: cookie SameSite=Strict + cek Origin + header khusus. */
function assertCsrf(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin) {
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch {
      /* abaikan */
    }
    if (!host || originHost !== host) throw new AppError("Permintaan ditolak (origin tidak valid).", 403, "CSRF");
  }
  if (req.headers.get("x-requested-with") !== "aurora-fetch") {
    throw new AppError("Permintaan ditolak (header keamanan tidak ada).", 403, "CSRF");
  }
}

export async function readJson<T = unknown>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw badRequest("Format data permintaan tidak valid");
  }
}

export async function currentSession(req: NextRequest): Promise<SessionData | null> {
  return decodeSession(req.cookies.get(SESSION_COOKIE)?.value);
}

/**
 * Pembungkus route handler: inisialisasi, CSRF, guard PIN per-fitur (HTTP 423 bila terkunci),
 * penanganan error terpusat, dan header anti-cache.
 */
export function route(opts: { feature?: FeatureKey; skipInit?: boolean }, fn: Handler) {
  return async (req: NextRequest, ctx: { params: Promise<Record<string, string>> }): Promise<Response> => {
    let outSession: SessionData | null | undefined;
    try {
      if (!opts.skipInit) await ensureInitialized();
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) assertCsrf(req);

      const session = await currentSession(req);
      if (opts.feature) {
        const pv = await getPinVersion();
        if (!isUnlocked(session, opts.feature, pv)) throw locked(opts.feature);
        outSession = { ...session!, at: Date.now() }; // sliding auto-lock
      }
      const params = ctx?.params ? await ctx.params : {};
      const out = await fn({
        req,
        params,
        session,
        client: clientId(req),
        setSession: (s) => {
          outSession = s;
        },
      });
      const res = out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
      applySession(res, outSession);
      res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      return res;
    } catch (e) {
      const { status, body } = toErrorBody(e);
      const res = NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } });
      return res;
    }
  };
}

function serializeCookie(name: string, value: string, opts: ReturnType<typeof cookieOptions>): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path}`, `Max-Age=${opts.maxAge}`];
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.secure) parts.push("Secure");
  if (opts.sameSite) {
    const ss = opts.sameSite[0].toUpperCase() + opts.sameSite.slice(1);
    parts.push(`SameSite=${ss}`);
  }
  return parts.join("; ");
}

function applySession(res: Response, s: SessionData | null | undefined) {
  if (s === undefined) return;
  const opts = s === null ? { ...cookieOptions(), maxAge: 0 } : cookieOptions();
  const value = s === null ? "" : encodeSession(s);
  if (res instanceof NextResponse) {
    res.cookies.set(SESSION_COOKIE, value, opts);
  } else {
    res.headers.append("Set-Cookie", serializeCookie(SESSION_COOKIE, value, opts));
  }
}

export function intParam(v: string | null, def: number, min = 1, max = 100000): number {
  const n = parseInt(v ?? "", 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}
