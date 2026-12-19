import { NextResponse } from "next/server";
import { route } from "@/lib/api/route";
import { buildSnapshot } from "@/services/backup";
import { timestampForFile } from "@/lib/csv";

export const GET = route({ feature: "backup" }, async () => {
  const snap = await buildSnapshot(false);
  return new NextResponse(JSON.stringify(snap, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="aurora-vetcare-export-${timestampForFile()}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
