import { z } from "zod";
import { readJson, route } from "@/lib/api/route";
import { settingsRepo } from "@/repositories/settings";
import { badRequest } from "@/lib/errors";
import { buildTestPage } from "@/lib/receipt/escpos";
import { RECEIPT_WIDTH } from "@/lib/receipt/text";
import { sendToNetworkPrinter, validatePrinterAddress } from "@/lib/print/network";

const schema = z.object({
  printer_ip: z.string().optional(),
  printer_port: z.string().optional(),
  paper_size: z.enum(["58mm", "80mm"]).optional(),
  auto_cut: z.boolean().optional(),
  cash_drawer: z.boolean().optional(),
});

/** Tes printer jaringan (TCP 9100) dari server. Mode browser/Windows RAW diuji dari browser. */
export const POST = route({ feature: "settings" }, async ({ req }) => {
  const input = schema.parse(await readJson(req).catch(() => ({})));
  const s = await settingsRepo.get();
  const ip = input.printer_ip ?? s.printer_ip;
  const port = input.printer_port ?? s.printer_port;
  if (!ip) throw badRequest("Alamat IP printer belum diisi");
  const { host, port: p } = validatePrinterAddress(ip, port);
  const paper = input.paper_size ?? s.paper_size;
  const data = buildTestPage(s.store_name, RECEIPT_WIDTH[paper], {
    autoCut: input.auto_cut ?? s.auto_cut,
    cashDrawer: input.cash_drawer ?? s.cash_drawer,
  });
  await sendToNetworkPrinter(host, p, data);
  return { ok: true, message: `Tes cetak terkirim ke ${host}:${p}` };
});
