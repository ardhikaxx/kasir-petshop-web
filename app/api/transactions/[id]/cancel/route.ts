import { readJson, route } from "@/lib/api/route";
import { cancelSchema } from "@/validators";
import { cancelTransaction } from "@/services/void";

export const POST = route({}, async ({ req, params }) => {
  const { reason } = cancelSchema.parse(await readJson(req));
  return cancelTransaction(params.id, reason);
});
