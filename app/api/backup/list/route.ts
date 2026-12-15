import { route } from "@/lib/api/route";
import { listBackupFiles } from "@/services/backup";

export const GET = route({ feature: "backup" }, async () => ({ files: await listBackupFiles() }));
