import { route } from "@/lib/api/route";
import { badRequest } from "@/lib/errors";
import { restoreFromJsonText } from "@/services/backup";

export const POST = route({ feature: "backup" }, async ({ req }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw badRequest("Pilih file backup JSON terlebih dahulu");
  if (file.size > 100 * 1024 * 1024) throw badRequest("Ukuran file maksimal 100MB");
  const text = await file.text();
  return restoreFromJsonText(text);
});
