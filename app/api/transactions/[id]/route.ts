import { route } from "@/lib/api/route";
import { transactionRepo } from "@/repositories/ledger";
import { settingsRepo } from "@/repositories/settings";
import { notFound } from "@/lib/errors";

export const GET = route({}, async ({ params }) => {
  const t = await transactionRepo.get(params.id);
  if (!t) throw notFound("Transaksi");
  const [items, settings] = await Promise.all([transactionRepo.items(t.id), settingsRepo.get()]);
  return { transaction: t, items, settings };
});
