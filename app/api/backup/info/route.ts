import { route } from "@/lib/api/route";
import { db } from "@/repositories/base";

export const GET = route({ feature: "backup" }, async () => {
  const started = Date.now();
  const meta = await db().get<Record<string, unknown>>("system/metadata");
  return {
    connected: true,
    latency_ms: Date.now() - started,
    project_id: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "-",
    database_url: process.env.FIREBASE_ADMIN_DATABASE_URL || process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "-",
    mode: db().kind,
    metadata: meta ?? {},
    synced_at: new Date().toISOString(),
  };
});
