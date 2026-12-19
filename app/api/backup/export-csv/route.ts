import { route } from "@/lib/api/route";
import { badRequest } from "@/lib/errors";
import { productRepo } from "@/repositories/catalog";
import { expenseRepo, movementRepo, transactionRepo } from "@/repositories/ledger";
import { csvResponse, timestampForFile, toCsv } from "@/lib/csv";
import { formatDateTimeWIB } from "@/utils/date";
import { EXPENSE_LABEL, MOVEMENT_LABEL, PAYMENT_LABEL } from "@/types";
import { grossProfit } from "@/lib/calc";

export const GET = route({ feature: "backup" }, async ({ req }) => {
  const type = req.nextUrl.searchParams.get("type");
  const ts = timestampForFile();

  if (type === "products") {
    const list = await productRepo.all(true);
    const csv = toCsv(
      ["ID", "SKU", "Barcode", "Nama", "Jenis", "Satuan", "HPP", "Harga Jual", "Stok", "Min Stok", "Aktif", "Dihapus"],
      list.map((p) => [p.id, p.sku, p.barcode ?? "", p.name, p.type, p.unit, p.cost_price, p.selling_price, p.stock, p.min_stock, p.is_active ? "Ya" : "Tidak", p.deleted_at ? "Ya" : "Tidak"]),
    );
    return csvResponse(csv, `produk-${ts}.csv`);
  }

  if (type === "transactions") {
    const list = await transactionRepo.recent(5000);
    const csv = toCsv(
      ["No. Transaksi", "Tanggal (WIB)", "Pelanggan", "Hewan", "Metode", "Status", "Subtotal", "Diskon", "Pajak", "HPP", "Grand Total", "Laba Kotor"],
      list.map((t) => [t.transaction_number, formatDateTimeWIB(t.transaction_date), t.customer_name ?? "", t.pet_name ?? "", PAYMENT_LABEL[t.payment_method] ?? t.payment_method, t.status, t.subtotal, t.discount_amount, t.tax_amount, t.total_cost, t.grand_total, t.status === "completed" ? grossProfit(t) : 0]),
    );
    return csvResponse(csv, `transaksi-${ts}.csv`);
  }

  if (type === "stock_movements") {
    const list = await movementRepo.recent(5000);
    const csv = toCsv(
      ["Tanggal (WIB)", "SKU", "Produk", "Tipe", "Jumlah", "Stok Sebelum", "Stok Sesudah", "HPP", "Referensi", "Catatan"],
      list.map((m) => [formatDateTimeWIB(m.created_at), m.product_sku, m.product_name, MOVEMENT_LABEL[m.type] ?? m.type, m.quantity, m.before_stock, m.after_stock, m.cost_price, m.reference_number ?? "", m.notes ?? ""]),
    );
    return csvResponse(csv, `mutasi-stok-${ts}.csv`);
  }

  if (type === "capital_expenses") {
    const list = await expenseRepo.all();
    const csv = toCsv(
      ["Tanggal (WIB)", "Kategori", "Judul", "Nominal", "Metode", "Catatan"],
      list.map((e) => [formatDateTimeWIB(e.expense_date), EXPENSE_LABEL[e.category] ?? e.category, e.title, e.amount, PAYMENT_LABEL[e.payment_method] ?? e.payment_method, e.notes ?? ""]),
    );
    return csvResponse(csv, `modal-pengeluaran-${ts}.csv`);
  }

  throw badRequest("Tipe ekspor CSV tidak valid (gunakan products, transactions, stock_movements, atau capital_expenses)");
});
