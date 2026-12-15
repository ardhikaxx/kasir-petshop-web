import { readJson, route } from "@/lib/api/route";
import { stockInSchema } from "@/validators";
import { stockIn } from "@/services/inventory";

export const POST = route({ feature: "inventory" }, async ({ req }) => {
  const input = stockInSchema.parse(await readJson(req));
  return { movement: await stockIn(input) };
});
