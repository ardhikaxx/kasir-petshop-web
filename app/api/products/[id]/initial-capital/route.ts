import { readJson, route } from "@/lib/api/route";
import { recordInitialCapitalSchema } from "@/validators";
import { recordProductInitialCapital } from "@/services/products";

export const POST = route({ feature: "products" }, async ({ req, params }) => {
  const input = recordInitialCapitalSchema.parse(await readJson(req));
  return recordProductInitialCapital(params.id, input);
});
