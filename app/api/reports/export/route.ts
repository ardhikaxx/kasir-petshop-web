import { route } from "@/lib/api/route";
import { getReport, parseRange } from "@/services/analytics";
import { csvResponse, timestampForFile, toCsv } from "@/lib/csv";
import { formatDateTimeWIB } from "@/utils/date";
import { grossProfit } from "@/lib/calc";
import { PAYMENT_LABEL } from "@/types";

export const GET = route({ feature: "reports" }, async ({ req }) => {
  const { from, to } = parseRange(req.nextUrl.searchParams);
  const r = await getReport(from, to);
  const csv = toCsv(
    ["No. Transaksi", "Tanggal (WIB)", "Pelanggan", "Hewan", "Metode", "Status", "Subtotal", "Diskon", "Pajak", "HPP", "Grand Total", "Estimasi Laba Kotor"],
    r.transactions.map((t) => [
      t.transaction_number,
      formatDateTimeWIB(t.transaction_date),
      t.customer_name ?? "",
      t.pet_name ?? "",
      PAYMENT_LABEL[t.payment_method],
      t.status,
      t.subtotal,
      t.discount_amount,
      t.tax_amount,
      t.total_cost,
      t.grand_total,
      t.status === "completed" ? grossProfit(t) : 0,
    ]),
  );
  return csvResponse(csv, `laporan-penjualan-${from}_${to}-${timestampForFile()}.csv`);
});
