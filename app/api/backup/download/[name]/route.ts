import { NextResponse } from "next/server";
import { route } from "@/lib/api/route";
import { readBackupFile } from "@/services/backup";

export const GET = route({ feature: "backup" }, async ({ params }) => {
  const buf = await readBackupFile(params.name);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${params.name}"`,
      "Cache-Control": "no-store",
    },
  });
});
