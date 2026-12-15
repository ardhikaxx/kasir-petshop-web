import { z } from "zod";
import { readJson, route } from "@/lib/api/route";
import { resetPinToDefault } from "@/services/pin";

const schema = z.object({ confirm: z.literal("RESET", { error: 'Ketik "RESET" untuk konfirmasi' }) });

/** Reset PIN ke default (2121): versi PIN berubah sehingga seluruh sesi yang terbuka menjadi tidak valid. */
export const POST = route({}, async ({ req, setSession }) => {
  schema.parse(await readJson(req));
  const version = await resetPinToDefault();
  setSession({ pin_unlocked_feature: null, pv: version, at: Date.now() });
  return { ok: true };
});
