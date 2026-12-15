import { route } from "@/lib/api/route";
import { generateSku } from "@/services/products";
import { categoryRepo } from "@/repositories/catalog";
import { settingsRepo } from "@/repositories/settings";

/** Data awal form produk baru: SKU otomatis, kategori, dan default minimum stok. */
export const GET = route({ feature: "products" }, async () => {
  const [sku, categories, settings] = await Promise.all([generateSku(), categoryRepo.all(), settingsRepo.get()]);
  return { sku, categories, default_min_stock: settings.default_min_stock };
});
