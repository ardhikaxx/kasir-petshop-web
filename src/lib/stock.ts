import type { Product } from "@/types";

export type StockStatus = "available" | "low" | "out";

/** habis: stok <= 0; menipis: 0 < stok <= minimum; tersedia: stok > minimum */
export function stockStatus(p: Pick<Product, "stock" | "min_stock">): StockStatus {
  if (p.stock <= 0) return "out";
  if (p.stock <= p.min_stock) return "low";
  return "available";
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  available: "Tersedia",
  low: "Stok Menipis",
  out: "Stok Habis",
};
