import { intParam, readJson, route } from "@/lib/api/route";
import { productSchema } from "@/validators";
import { createProduct, listProducts } from "@/services/products";
import { categoryRepo } from "@/repositories/catalog";

export const GET = route({ feature: "products" }, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  const [page, categories] = await Promise.all([
    listProducts({
      q: sp.get("q") ?? "",
      category_id: sp.get("category_id") ?? "",
      stock: (sp.get("stock") ?? "all") as "all" | "available" | "low" | "out",
      page: intParam(sp.get("page"), 1),
      pageSize: 15,
    }),
    categoryRepo.all(),
  ]);
  return { ...page, categories };
});

export const POST = route({ feature: "products" }, async ({ req }) => {
  const input = productSchema.parse(await readJson(req));
  return { product: await createProduct(input) };
});
