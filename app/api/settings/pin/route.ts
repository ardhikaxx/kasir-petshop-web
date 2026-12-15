import { readJson, route } from "@/lib/api/route";
import { changePinSchema } from "@/validators";
import { changePin } from "@/services/pin";

/** Ganti PIN: verifikasi PIN saat ini di server, simpan hash bcrypt baru. Sesi pemanggil tetap terbuka (versi PIN baru). */
export const POST = route({ feature: "settings" }, async ({ req, client, setSession }) => {
  const input = changePinSchema.parse(await readJson(req));
  const version = await changePin(input.current_pin, input.new_pin, client);
  setSession({ pin_unlocked_feature: "settings", pv: version, at: Date.now() });
  return { ok: true };
});
