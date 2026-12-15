import { intParam, readJson, route } from "@/lib/api/route";
import { categorySchema } from "@/validators";
import { createCategory, listCategories } from "@/services/catalog-admin";

export const GET = route({ feature: "categories" }, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  return listCategories({ q: sp.get("q") ?? "", page: intParam(sp.get("page"), 1), pageSize: 15 });
});

export const POST = route({ feature: "categories" }, async ({ req }) => {
  const input = categorySchema.parse(await readJson(req));
  return { category: await createCategory(input) };
});
