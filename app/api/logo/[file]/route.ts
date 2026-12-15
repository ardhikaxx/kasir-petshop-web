import { route } from "@/lib/api/route";
import { readLogoFile } from "@/services/logo";

/** Menyajikan logo yang tersimpan di server. SVG disajikan dengan CSP sandbox agar skrip tidak dapat berjalan. */
export const GET = route({ skipInit: true }, async ({ params }) => {
  const f = await readLogoFile(params.file);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Cache-Control": "public, max-age=3600",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
