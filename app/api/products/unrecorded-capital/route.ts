import { readJson, route } from "@/lib/api/route";
import { bulkInitialCapitalSchema } from "@/validators";
import { bulkRecordInitialCapital, listUnrecordedInitialCapital } from "@/services/products";

export const GET = route({ feature: "products" }, async () => listUnrecordedInitialCapital());

export const POST = route({ feature: "products" }, async ({ req }) => {
  const input = bulkInitialCapitalSchema.parse(await readJson(req));
  return bulkRecordInitialCapital(input);
});
