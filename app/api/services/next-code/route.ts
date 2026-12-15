import { route } from "@/lib/api/route";
import { nextServiceCode } from "@/services/catalog-admin";
import { categoryRepo } from "@/repositories/catalog";

export const GET = route({ feature: "services" }, async () => {
  const [code, categories] = await Promise.all([nextServiceCode(), categoryRepo.all()]);
  return { code, categories };
});
