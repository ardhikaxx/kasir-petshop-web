import { intParam, readJson, route } from "@/lib/api/route";
import { serviceSchema } from "@/validators";
import { createService, listServices } from "@/services/catalog-admin";
import { categoryRepo } from "@/repositories/catalog";

export const GET = route({ feature: "services" }, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  const [page, categories] = await Promise.all([
    listServices({ q: sp.get("q") ?? "", category_id: sp.get("category_id") ?? "", page: intParam(sp.get("page"), 1), pageSize: 15 }),
    categoryRepo.all(),
  ]);
  return { ...page, categories };
});

export const POST = route({ feature: "services" }, async ({ req }) => {
  const input = serviceSchema.parse(await readJson(req));
  return { service: await createService(input) };
});
