import { readJson, route } from "@/lib/api/route";
import { productSchema } from "@/validators";
import { deleteProduct, updateProduct } from "@/services/products";
import { productRepo, categoryRepo } from "@/repositories/catalog";
import { notFound } from "@/lib/errors";

export const GET = route({ feature: "products" }, async ({ params }) => {
  const product = await productRepo.get(params.id);
  if (!product || product.deleted_at) throw notFound("Produk");
  return { product, categories: await categoryRepo.all() };
});

export const PUT = route({ feature: "products" }, async ({ req, params }) => {
  const input = productSchema.parse(await readJson(req));
  return { product: await updateProduct(params.id, input) };
});

export const DELETE = route({ feature: "products" }, async ({ params }) => deleteProduct(params.id));
