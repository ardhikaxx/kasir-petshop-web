import { route } from "@/lib/api/route";
import { categoryRepo, productRepo, serviceRepo } from "@/repositories/catalog";
import { settingsRepo } from "@/repositories/settings";

/** Katalog POS: seluruh produk & layanan aktif dimuat sekali ke memori klien (pencarian lokal). */
export const GET = route({}, async () => {
  const [products, services, categories, settings] = await Promise.all([
    productRepo.all(),
    serviceRepo.all(),
    categoryRepo.all(),
    settingsRepo.get(),
  ]);
  return {
    products: products.filter((p) => p.is_active),
    services: services.filter((s) => s.is_active),
    categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.type, slug: c.slug })),
    settings,
    server_time: new Date().toISOString(),
  };
});
