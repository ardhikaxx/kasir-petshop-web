import { route } from "@/lib/api/route";
import { initializeDatabase } from "@/services/init";
import { db } from "@/repositories/base";
import { recoverPendingOperations } from "@/services/recovery";

/** Status inisialisasi & kesehatan database. */
export const GET = route({}, async () => {
  const started = Date.now();
  const meta = await db().get<{ schema_version: number; initialized_at: string }>("system/metadata");
  return { ok: true, initialized: !!meta, schema_version: meta?.schema_version ?? null, latency_ms: Date.now() - started, mode: db().kind };
});

/** Inisialisasi ulang aman: hanya mengisi data awal yang belum ada, tidak menimpa data yang sudah ada. */
export const POST = route({}, async () => {
  const report = await initializeDatabase();
  const recovery = await recoverPendingOperations({ force: true });
  return { ok: true, report, recovery };
});
