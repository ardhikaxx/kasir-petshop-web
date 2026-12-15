import { route } from "@/lib/api/route";
import { getPinVersion } from "@/services/pin";
import { AUTO_LOCK_MS, isUnlocked } from "@/lib/auth/session";
import { FEATURES } from "@/types";

/** Status kunci saat ini (tanpa membocorkan hash PIN). */
export const GET = route({}, async ({ session }) => {
  const pv = await getPinVersion();
  const unlocked = FEATURES.find((f) => isUnlocked(session, f, pv)) ?? null;
  return { unlocked_feature: unlocked, auto_lock_ms: AUTO_LOCK_MS };
});
