import { z } from "zod";
import { readJson, route } from "@/lib/api/route";
import { settingsRepo } from "@/repositories/settings";
import { transactionRepo } from "@/repositories/ledger";
import { notFound, badRequest } from "@/lib/errors";
import { buildReceiptLines, RECEIPT_WIDTH } from "@/lib/receipt/text";
import { buildEscPos } from "@/lib/receipt/escpos";
import { sendToNetworkPrinter, validatePrinterAddress } from "@/lib/print/network";

const schema = z.object({ transaction_id: z.string().min(1) });

/** Cetak struk ke printer jaringan (ESC/POS via TCP) dari backend. */
export const POST = route({}, async ({ req }) => {
  const { transaction_id } = schema.parse(await readJson(req));
  const s = await settingsRepo.get();
  if (s.printer_mode !== "network") throw badRequest("Mode printer saat ini bukan Network Printing");
  const t = await transactionRepo.get(transaction_id);
  if (!t) throw notFound("Transaksi");
  const items = await transactionRepo.items(t.id);
  const { host, port } = validatePrinterAddress(s.printer_ip, s.printer_port);
  void RECEIPT_WIDTH;
  const data = buildEscPos(buildReceiptLines(t, items, s), { autoCut: s.auto_cut, cashDrawer: s.cash_drawer && t.payment_method === "cash" });
  await sendToNetworkPrinter(host, port, data);
  return { ok: true };
});
