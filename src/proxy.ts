import { NextResponse, type NextRequest } from "next/server";
import { featureForPath, SESSION_COOKIE } from "@/lib/auth/features";
import { cookieOptions, decodeSession, encodeSession } from "@/lib/auth/session";

const NO_STORE = "no-store, no-cache, must-revalidate, max-age=0";

/**
 * Next.js Proxy (Middleware):
 * 1. Saat berpindah ke menu terbuka (/pos, /dashboard, /transactions) atau ke menu terproteksi LAIN,
 *    hapus `pin_unlocked_feature` dari cookie sesi sehingga hanya satu menu terproteksi yang terbuka dalam satu waktu.
 * 2. Terapkan header anti-cache pada seluruh halaman terproteksi agar tombol Back browser tidak menampilkan data sensitif.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/") || pathname.startsWith("/_next/") || pathname.includes(".")) {
    return NextResponse.next();
  }

  const res = NextResponse.next();
  const targetFeature = featureForPath(pathname);

  if (targetFeature) {
    res.headers.set("Cache-Control", NO_STORE);
    res.headers.set("Pragma", "no-cache");
    res.headers.set("Expires", "0");
  }

  const rawCookie = req.cookies.get(SESSION_COOKIE)?.value;
  const session = decodeSession(rawCookie);
  if (session && session.pin_unlocked_feature !== null && session.pin_unlocked_feature !== targetFeature) {
    const cleared = encodeSession({ ...session, pin_unlocked_feature: null, at: Date.now() });
    res.cookies.set(SESSION_COOKIE, cleared, cookieOptions());
  }

  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
