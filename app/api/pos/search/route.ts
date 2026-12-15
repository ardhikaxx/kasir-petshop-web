import { route } from "@/lib/api/route";
import { productRepo, serviceRepo } from "@/repositories/catalog";

/** Pencarian server-side: ?barcode= (exact match) atau ?q= (nama / SKU / barcode / kode layanan). */
export const GET = route({}, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  const barcode = sp.get("barcode")?.trim();
  const q = sp.get("q")?.trim().toLowerCase();
  const [products, services] = await Promise.all([productRepo.all(), serviceRepo.all()]);
  const ap = products.filter((p) => p.is_active);
  const as = services.filter((s) => s.is_active);
  if (barcode) {
    const product = ap.find((p) => p.barcode === barcode) ?? null;
    return { product, found: !!product };
  }
  if (!q) return { products: [], services: [] };
  return {
    products: ap.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode ?? "").toLowerCase().includes(q)).slice(0, 30),
    services: as.filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)).slice(0, 30),
  };
});
