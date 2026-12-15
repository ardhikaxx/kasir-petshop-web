import { route } from "@/lib/api/route";
import { getPinVersion } from "@/services/pin";

/** Kunci semua menu terproteksi (auto-lock / tombol kunci). */
export const POST = route({}, async ({ setSession }) => {
  const pv = (await getPinVersion()) ?? "0";
  setSession({ pin_unlocked_feature: null, pv, at: Date.now() });
  return { ok: true };
});
