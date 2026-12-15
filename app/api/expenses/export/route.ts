import { route } from "@/lib/api/route";
import { filterExpenses } from "@/services/expenses";
import { csvResponse, timestampForFile, toCsv } from "@/lib/csv";
import { formatDateTimeWIB } from "@/utils/date";
import { EXPENSE_LABEL, PAYMENT_LABEL, type ExpenseCategory, type PaymentMethod } from "@/types";

export const GET = route({ feature: "expenses" }, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  const list = await filterExpenses({
    q: sp.get("q") ?? "",
    category: (sp.get("category") ?? "") as ExpenseCategory | "",
    payment_method: (sp.get("payment_method") ?? "") as PaymentMethod | "",
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
  });
  const csv = toCsv(
    ["Tanggal (WIB)", "Kategori", "Judul", "Nominal", "Metode Pembayaran", "Catatan"],
    list.map((e) => [formatDateTimeWIB(e.expense_date), EXPENSE_LABEL[e.category], e.title, e.amount, PAYMENT_LABEL[e.payment_method], e.notes ?? ""]),
  );
  return csvResponse(csv, `modal-pengeluaran-${timestampForFile()}.csv`);
});
