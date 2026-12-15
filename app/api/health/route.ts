import { route } from "@/lib/api/route";
import { db } from "@/repositories/base";
import { recoverPendingOperations } from "@/services/recovery";

export const GET = route({}, async () => {
  const started = Date.now();
  await db().get("system/metadata/schema_version");
  const recovery = await recoverPendingOperations();
  return { ok: true, latency_ms: Date.now() - started, mode: db().kind, recovered: recovery.recovered.length };
});
