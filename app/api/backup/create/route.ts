import { route } from "@/lib/api/route";
import { createBackupFile } from "@/services/backup";

export const POST = route({ feature: "backup" }, async () => createBackupFile("backup"));
