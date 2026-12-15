import { readJson, route } from "@/lib/api/route";
import { settingsUpdateSchema } from "@/validators";
import { settingsRepo } from "@/repositories/settings";

export const GET = route({ feature: "settings" }, async () => ({ settings: await settingsRepo.get() }));

export const PUT = route({ feature: "settings" }, async ({ req }) => {
  const input = settingsUpdateSchema.parse(await readJson(req));
  await settingsRepo.update(input);
  return { settings: await settingsRepo.get() };
});
