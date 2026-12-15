import { readJson, route } from "@/lib/api/route";
import { checkoutSchema } from "@/validators";
import { checkout } from "@/services/checkout";
import { recoverPendingOperations } from "@/services/recovery";
import { settingsRepo } from "@/repositories/settings";
import type { CheckoutRequest } from "@/types";

export const POST = route({}, async ({ req }) => {
  const body = checkoutSchema.parse(await readJson(req));
  await recoverPendingOperations().catch(() => undefined); // pulihkan operasi terputus yang sudah kedaluwarsa
  const result = await checkout(body as CheckoutRequest);
  const settings = await settingsRepo.get();
  return { ...result, settings };
});
