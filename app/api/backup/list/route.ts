import { route } from "@/lib/api/route";
import { listBackupFilesWithStorage } from "@/services/backup";

export const GET = route({ feature: "backup" }, async () => listBackupFilesWithStorage());
