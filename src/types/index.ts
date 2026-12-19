// Seluruh entitas database Aurora Vetcare (Firebase Realtime Database).
// Catatan: RTDB tidak menyimpan nilai null/undefined, sehingga field opsional dapat tidak ada saat dibaca.

export type CategoryType = "product" | "service" | "all";
export const CATEGORY_TYPE_LABEL: Record<CategoryType, string> = {
  product: "Produk Fisik",
  service: "Layanan Jasa",
  all: "Keduanya",
};

export const PRODUCT_TYPES = [
  "Makanan",
  "Obat/Vitamin",
  "Pasir",
  "Aksesori",
  "Mainan",
  "Kandang",
  "Perlengkapan",
  "Lainnya",
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const PRODUCT_UNITS = ["pcs", "kg", "pouch", "kaleng", "botol", "pack", "karung", "ml", "Caps", "Tab", "Vial", "Ampoul"] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const PET_TYPES = ["Kucing", "Anjing", "Kelinci", "Hamster", "Burung", "Reptil", "Lainnya"] as const;
export type PetType = (typeof PET_TYPES)[number];

export type PaymentMethod = "cash" | "qris" | "transfer";
export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer Bank",
};
export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "qris", "transfer"];

export type DiscountType = "none" | "percentage" | "fixed";
export type TransactionStatus = "completed" | "cancelled";
export type ItemType = "product" | "service";

export type MovementType = "initial" | "in" | "sale" | "adjustment" | "reversal";
export const MOVEMENT_LABEL: Record<MovementType, string> = {
  initial: "Stok Awal",
  in: "Stok Masuk",
  sale: "Penjualan",
  adjustment: "Koreksi",
  reversal: "Pembatalan",
};
export type ReferenceType = "initial_stock" | "restock" | "sale" | "correction" | "cancellation" | "stock_opname";

export type ExpenseCategory = "operasional" | "kulakan" | "modal_awal" | "lainnya";
export const EXPENSE_CATEGORIES: ExpenseCategory[] = ["operasional", "kulakan", "modal_awal", "lainnya"];
export type InitialCapitalCategory = "kulakan" | "modal_awal";
export const INITIAL_CAPITAL_CATEGORIES: InitialCapitalCategory[] = ["kulakan", "modal_awal"];
export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  operasional: "Operasional",
  kulakan: "Kulakan (Belanja Stok)",
  modal_awal: "Modal Awal & Investasi",
  lainnya: "Lainnya",
};

export type PrinterMode = "browser" | "windows_raw" | "network";
export type PaperSize = "58mm" | "80mm";

export interface Timestamps {
  created_at: string;
  updated_at: string;
}

export interface Category extends Timestamps {
  id: string;
  name: string;
  slug: string;
  type: CategoryType;
  description?: string;
}

export interface Product extends Timestamps {
  id: string;
  category_id?: string | null;
  sku: string;
  barcode?: string;
  name: string;
  type: ProductType;
  unit: ProductUnit;
  cost_price: number;
  selling_price: number;
  stock: number;
  min_stock: number;
  description?: string;
  is_active: boolean;
  deleted_at?: string | null;
  /** Penanda opsional bila pengguna memilih menyembunyikan pengingat modal stok awal (mis. sudah dicatat manual). */
  initial_capital_skipped?: boolean;
}

export type InitialCapitalSource = "initial_movement" | "current_stock" | "none";

export interface ProductInitialCapitalStatus {
  recorded: boolean;
  skipped: boolean;
  expense: CapitalExpense | null;
  suggested_quantity: number;
  suggested_cost_price: number;
  suggested_amount: number;
  suggested_date: string; // YYYY-MM-DD (WIB)
  source: InitialCapitalSource;
}

export interface UnrecordedInitialCapitalItem {
  product_id: string;
  sku: string;
  name: string;
  unit: ProductUnit;
  created_at: string;
  suggested_date: string; // YYYY-MM-DD (WIB)
  suggested_quantity: number;
  suggested_cost_price: number;
  suggested_amount: number;
  source: InitialCapitalSource;
  current_stock: number;
}

export interface Service extends Timestamps {
  id: string;
  category_id?: string | null;
  code: string;
  name: string;
  price: number;
  cost_price: number;
  estimated_duration?: number; // menit
  description?: string;
  is_active: boolean;
  deleted_at?: string | null;
}

export interface StockMovement extends Timestamps {
  id: string;
  product_id: string;
  product_name: string; // snapshot
  product_sku: string; // snapshot
  type: MovementType;
  quantity: number; // bertanda: + masuk, - keluar
  before_stock: number;
  after_stock: number;
  cost_price: number;
  reference_number?: string;
  reference_type?: ReferenceType;
  reference_id?: string;
  notes?: string;
}

export interface Transaction extends Timestamps {
  id: string;
  transaction_number: string;
  transaction_date: string; // ISO UTC
  customer_name?: string;
  pet_name?: string;
  pet_type?: string;
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  tax_percentage: number;
  tax_amount: number;
  grand_total: number;
  total_cost: number;
  payment_method: PaymentMethod;
  payment_amount: number;
  change_amount: number;
  payment_notes?: string;
  status: TransactionStatus;
  notes?: string;
  cashier_name: string;
  item_count: number;
  idempotency_key?: string;
  cancelled_at?: string;
  cancel_reason?: string;
}

export interface TransactionItem extends Timestamps {
  id: string;
  transaction_id: string;
  item_type: ItemType;
  product_id?: string;
  service_id?: string;
  item_name: string;
  sku: string; // SKU produk atau kode layanan (snapshot)
  unit?: string;
  cost_price: number;
  unit_price: number;
  quantity: number;
  discount: number;
  subtotal: number;
  // denormalisasi untuk laporan (diperbarui saat void)
  transaction_date: string;
  status: TransactionStatus;
}

export interface CapitalExpense extends Timestamps {
  id: string;
  expense_date: string; // ISO UTC
  category: ExpenseCategory;
  title: string;
  amount: number;
  payment_method: PaymentMethod;
  stock_movement_id?: string;
  supplier_invoice?: string;
  notes?: string;
}

export interface TransactionDetail {
  transaction: Transaction;
  items: TransactionItem[];
}

export interface StoreSettings {
  store_name: string;
  store_phone: string;
  store_email: string;
  store_address: string;
  store_logo_url: string;
  paper_size: PaperSize;
  printer_mode: PrinterMode;
  printer_name: string;
  printer_ip: string;
  printer_port: string;
  auto_cut: boolean;
  cash_drawer: boolean;
  receipt_footer: string;
  tax_enabled: boolean;
  tax_percentage: number;
  currency: string;
  timezone: string;
  default_min_stock: number;
  initial_capital: number;
}

export interface CartLineInput {
  kind: ItemType;
  id: string;
  quantity: number;
}

export interface CheckoutRequest {
  idempotency_key: string;
  items: CartLineInput[];
  discount_type: DiscountType;
  discount_value: number;
  payment_method: PaymentMethod;
  payment_amount: number;
  payment_notes?: string;
  customer_name?: string;
  pet_name?: string;
  pet_type?: string;
  notes?: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export type FeatureKey =
  | "products"
  | "categories"
  | "inventory"
  | "services"
  | "expenses"
  | "reports"
  | "settings"
  | "backup";

export const FEATURES: FeatureKey[] = [
  "products",
  "categories",
  "inventory",
  "expenses",
  "services",
  "reports",
  "settings",
  "backup",
];

export const FEATURE_LABEL: Record<FeatureKey, string> = {
  products: "Manajemen Produk",
  categories: "Kategori",
  inventory: "Stok & Mutasi",
  services: "Layanan Jasa",
  expenses: "Modal & Pengeluaran",
  reports: "Laporan Penjualan",
  settings: "Pengaturan",
  backup: "Backup & Restore",
};

export interface ApiError {
  error: string;
  code?: string;
  feature?: FeatureKey;
  details?: unknown;
}
