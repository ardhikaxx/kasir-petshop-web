import { intParam, route } from "@/lib/api/route";
import { listMovements } from "@/services/inventory";
import { productRepo } from "@/repositories/catalog";
import type { MovementType } from "@/types";

export const GET = route({ feature: "inventory" }, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  const [page, products] = await Promise.all([
    listMovements({
      product_id: sp.get("product_id") ?? undefined,
      type: (sp.get("type") ?? "") as MovementType | "",
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      page: intParam(sp.get("page"), 1),
      pageSize: 20,
    }),
    productRepo.all(),
  ]);
  return { ...page, products: products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, stock: p.stock, cost_price: p.cost_price, unit: p.unit, is_active: p.is_active })) };
});
