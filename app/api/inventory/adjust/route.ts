import { readJson, route } from "@/lib/api/route";
import { adjustSchema } from "@/validators";
import { adjustStock } from "@/services/inventory";

export const POST = route({ feature: "inventory" }, async ({ req }) => {
  const input = adjustSchema.parse(await readJson(req));
  const movement = await adjustStock(input);
  return { movement, changed: !!movement };
});
