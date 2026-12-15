import { z } from "zod";
import { readJson, route } from "@/lib/api/route";
import { resetTransactionHistory } from "@/services/maintenance";

const schema = z.object({
  confirm: z.literal("HAPUS RIWAYAT", { error: 'Ketik "HAPUS RIWAYAT" untuk konfirmasi' }),
});

export const POST = route({ feature: "settings" }, async ({ req }) => {
  schema.parse(await readJson(req));
  return { ok: true, deleted: await resetTransactionHistory() };
});
