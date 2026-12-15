import { readJson, route } from "@/lib/api/route";
import { categorySchema } from "@/validators";
import { deleteCategory, updateCategory } from "@/services/catalog-admin";

export const PUT = route({ feature: "categories" }, async ({ req, params }) => {
  const input = categorySchema.parse(await readJson(req));
  return { category: await updateCategory(params.id, input) };
});

export const DELETE = route({ feature: "categories" }, async ({ params }) => deleteCategory(params.id));
