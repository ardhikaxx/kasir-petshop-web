import { z } from "zod";
import { readJson, route } from "@/lib/api/route";
import { pinSchema } from "@/validators";
import { FEATURES, type FeatureKey } from "@/types";
import { verifyPin } from "@/services/pin";

const schema = z.object({
  feature: z.enum(FEATURES as [FeatureKey, ...FeatureKey[]], { error: "Fitur tidak valid" }),
  pin: pinSchema,
});

/** Verifikasi PIN 4 digit di server; sesi hanya menyimpan satu fitur aktif (pin_unlocked_feature). */
export const POST = route({}, async ({ req, client, setSession }) => {
  const { feature, pin } = schema.parse(await readJson(req));
  const { pin_version } = await verifyPin(pin, client);
  setSession({ pin_unlocked_feature: feature, pv: pin_version, at: Date.now() });
  return { ok: true, feature };
});
