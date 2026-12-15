import { route } from "@/lib/api/route";
import { badRequest } from "@/lib/errors";
import { saveLogo } from "@/services/logo";

export const POST = route({ feature: "settings" }, async ({ req }) => {
  const form = await req.formData();
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) throw badRequest("Pilih file logo terlebih dahulu");
  return saveLogo(file);
});
