import { z } from "zod";
import { PAYMENT_METHODS, PET_TYPES, PRODUCT_TYPES, PRODUCT_UNITS, EXPENSE_CATEGORIES } from "@/types";
import { isValidDateKey } from "@/utils/date";

export const money = (label = "Nilai") =>
  z.number({ error: `${label} harus berupa angka` }).int(`${label} harus bilangan bulat`).min(0, `${label} tidak boleh negatif`).max(1_000_000_000_000, `${label} terlalu besar`);

export const qtyInt = (label = "Jumlah") =>
  z.number({ error: `${label} harus berupa angka` }).int(`${label} harus bilangan bulat`).min(0, `${label} tidak boleh negatif`).max(10_000_000, `${label} terlalu besar`);

const optText = (max: number) => z.string().trim().max(max, `Maksimal ${max} karakter`).optional().default("");
const idOrNull = z.string().trim().min(1).nullable().optional();

export const paymentMethodSchema = z.enum(PAYMENT_METHODS as [string, ...string[]], { error: "Metode pembayaran tidak valid" });
export const initialCapitalCategorySchema = z.enum(["kulakan", "modal_awal"], { error: "Kategori modal tidak valid" });

/* ---------------- Kategori ---------------- */
export const categorySchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(80, "Nama maksimal 80 karakter"),
  slug: z.string().trim().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$|^$/, "Slug hanya huruf kecil, angka, dan tanda hubung").optional().default(""),
  type: z.enum(["product", "service", "all"], { error: "Tipe kategori tidak valid" }),
  description: optText(300),
});

/* ---------------- Produk ---------------- */
export const productSchema = z.object({
  category_id: idOrNull,
  sku: z.string().trim().min(1, "SKU wajib diisi").max(40, "SKU maksimal 40 karakter").regex(/^[A-Za-z0-9._\-/]+$/, "SKU hanya huruf, angka, titik, strip, atau garis miring"),
  barcode: z.string().trim().max(64, "Barcode maksimal 64 karakter").optional().default(""),
  name: z.string().trim().min(1, "Nama produk wajib diisi").max(120, "Nama maksimal 120 karakter"),
  type: z.enum(PRODUCT_TYPES, { error: "Jenis produk tidak valid" }),
  unit: z.enum(PRODUCT_UNITS, { error: "Satuan tidak valid" }),
  cost_price: money("HPP"),
  selling_price: money("Harga jual"),
  stock: qtyInt("Stok"),
  min_stock: qtyInt("Minimum stok"),
  description: optText(500),
  is_active: z.boolean().optional().default(true),
  // opsi stok awal (hanya saat membuat produk)
  record_initial_capital: z.boolean().optional().default(false),
  initial_capital_total: money("Total modal").optional(),
  initial_capital_category: initialCapitalCategorySchema.optional().default("kulakan"),
  initial_payment_method: paymentMethodSchema.optional().default("cash"),
});
export type ProductInput = z.infer<typeof productSchema>;

export const recordInitialCapitalSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("record"),
    expense_date: z.string().refine(isValidDateKey, "Tanggal tidak valid (YYYY-MM-DD)"),
    amount: z.number({ error: "Nominal harus angka" }).int("Nominal harus bilangan bulat").min(1, "Nominal harus lebih dari 0").max(1_000_000_000_000),
    category: initialCapitalCategorySchema.optional().default("kulakan"),
    payment_method: paymentMethodSchema.optional().default("cash"),
    notes: optText(300),
  }),
  z.object({
    action: z.literal("skip"),
  }),
  z.object({
    action: z.literal("unskip"),
  }),
]);
export type RecordInitialCapitalInput = z.infer<typeof recordInitialCapitalSchema>;

export const bulkInitialCapitalSchema = z
  .object({
    items: z
      .array(
        z.object({
          product_id: z.string().min(1),
          amount: z.number({ error: "Nominal harus angka" }).int("Nominal harus bilangan bulat").min(1, "Nominal harus lebih dari 0").max(1_000_000_000_000).optional(),
        }),
      )
      .max(1000)
      .default([]),
    skip_product_ids: z.array(z.string().min(1)).max(1000).optional().default([]),
    category: initialCapitalCategorySchema.optional().default("kulakan"),
    payment_method: paymentMethodSchema.optional().default("cash"),
    date_mode: z.enum(["product_created", "custom"]).optional().default("product_created"),
    expense_date: z.string().refine(isValidDateKey, "Tanggal tidak valid (YYYY-MM-DD)").optional(),
    notes: optText(300),
  })
  .refine((v) => v.items.length > 0 || v.skip_product_ids.length > 0, {
    message: "Pilih minimal satu produk untuk dicatat atau diabaikan",
  })
  .refine((v) => v.date_mode !== "custom" || Boolean(v.expense_date), {
    message: "Tanggal wajib diisi jika memilih tanggal tertentu",
    path: ["expense_date"],
  });
export type BulkInitialCapitalInput = z.infer<typeof bulkInitialCapitalSchema>;

/* ---------------- Layanan ---------------- */
export const serviceSchema = z.object({
  category_id: idOrNull,
  code: z.string().trim().min(1, "Kode layanan wajib diisi").max(30).regex(/^[A-Za-z0-9._\-]+$/, "Kode hanya huruf, angka, titik, atau strip"),
  name: z.string().trim().min(1, "Nama layanan wajib diisi").max(120),
  price: money("Harga jual"),
  cost_price: money("HPP layanan").optional().default(0),
  estimated_duration: qtyInt("Durasi").max(10080).optional().default(0),
  description: optText(500),
  is_active: z.boolean().optional().default(true),
});
export type ServiceInput = z.infer<typeof serviceSchema>;

/* ---------------- Inventori ---------------- */
export const stockInSchema = z
  .object({
    product_id: z.string().min(1, "Pilih produk"),
    quantity: z.number({ error: "Jumlah harus angka" }).int("Jumlah harus bilangan bulat").min(1, "Jumlah stok masuk minimal 1").max(10_000_000),
    new_cost_price: money("HPP baru").optional(),
    total_capital: money("Total modal").optional(),
    record_expense: z.boolean().optional().default(false),
    payment_method: paymentMethodSchema.optional().default("cash"),
    supplier_invoice: optText(60),
    notes: optText(300),
    operation_key: z.string().min(8).max(80).optional(),
  });
export type StockInInput = z.infer<typeof stockInSchema>;

export const adjustSchema = z.object({
  product_id: z.string().min(1, "Pilih produk"),
  actual_stock: qtyInt("Stok aktual"),
  reason: z.string().trim().min(3, "Alasan penyesuaian wajib diisi").max(200),
  notes: optText(300),
  operation_key: z.string().min(8).max(80).optional(),
});

/* ---------------- Pengeluaran ---------------- */
export const expenseSchema = z.object({
  expense_date: z.string().refine(isValidDateKey, "Tanggal tidak valid (YYYY-MM-DD)"),
  category: z.enum(EXPENSE_CATEGORIES as [string, ...string[]], { error: "Kategori tidak valid" }),
  title: z.string().trim().min(1, "Judul wajib diisi").max(120),
  amount: z.number({ error: "Nominal harus angka" }).int("Nominal harus bilangan bulat").min(1, "Nominal harus lebih dari 0").max(1_000_000_000_000),
  payment_method: paymentMethodSchema,
  notes: optText(300),
});

/* ---------------- Checkout ---------------- */
export const checkoutSchema = z.object({
  idempotency_key: z.string().min(8, "Kunci idempotensi tidak valid").max(80),
  items: z
    .array(
      z.object({
        kind: z.enum(["product", "service"]),
        id: z.string().min(1),
        quantity: z.number().int("Jumlah harus bilangan bulat").min(1, "Jumlah minimal 1").max(100000),
      }),
    )
    .min(1, "Keranjang kosong")
    .max(200),
  discount_type: z.enum(["none", "percentage", "fixed"]).default("none"),
  discount_value: z.number().min(0, "Diskon tidak boleh negatif").default(0),
  payment_method: paymentMethodSchema,
  payment_amount: z.number().min(0).default(0),
  payment_notes: optText(200),
  customer_name: optText(80),
  pet_name: optText(60),
  pet_type: z.enum(PET_TYPES).or(z.literal("")).optional().default(""),
  notes: optText(300),
});

export const cancelSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan wajib diisi (minimal 3 karakter)").max(300),
});

/* ---------------- PIN & Pengaturan ---------------- */
export const pinSchema = z.string().regex(/^\d{4}$/, "PIN harus 4 digit angka");

export const changePinSchema = z
  .object({ current_pin: pinSchema, new_pin: pinSchema, confirm_pin: pinSchema })
  .refine((v) => v.new_pin === v.confirm_pin, { message: "Konfirmasi PIN tidak cocok", path: ["confirm_pin"] });

export const settingsUpdateSchema = z.object({
  store_name: z.string().trim().min(1, "Nama toko wajib diisi").max(80).optional(),
  store_phone: z.string().trim().max(30).regex(/^[0-9+\-() ]*$/, "Nomor telepon tidak valid").optional(),
  store_email: z.string().trim().max(80).email("Email tidak valid").or(z.literal("")).optional(),
  store_address: z.string().trim().max(200).optional(),
  paper_size: z.enum(["58mm", "80mm"]).optional(),
  printer_mode: z.enum(["browser", "windows_raw", "network"]).optional(),
  printer_name: z.string().trim().max(120).optional(),
  printer_ip: z.string().trim().max(60).optional(),
  printer_port: z.string().trim().regex(/^\d{1,5}$/, "Port tidak valid").optional(),
  auto_cut: z.boolean().optional(),
  cash_drawer: z.boolean().optional(),
  receipt_footer: z.string().max(300).optional(),
  tax_enabled: z.boolean().optional(),
  tax_percentage: z.number().min(0, "Pajak minimal 0%").max(100, "Pajak maksimal 100%").optional(),
  currency: z.string().trim().min(1).max(5).optional(),
  timezone: z.string().trim().min(1).max(40).optional(),
  default_min_stock: qtyInt("Minimum stok").optional(),
  initial_capital: money("Modal awal").optional(),
  store_logo_url: z.string().max(500).optional(),
});
