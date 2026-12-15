import { route } from "@/lib/api/route";
import { settingsRepo } from "@/repositories/settings";

/** Identitas toko & pengaturan struk/pajak (tanpa hash PIN). */
export const GET = route({}, async () => ({ settings: await settingsRepo.get() }));
