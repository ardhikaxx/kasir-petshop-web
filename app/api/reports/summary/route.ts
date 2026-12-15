import { route } from "@/lib/api/route";
import { getReport, parseRange } from "@/services/analytics";

export const GET = route({ feature: "reports" }, async ({ req }) => {
  const { from, to } = parseRange(req.nextUrl.searchParams);
  return getReport(from, to);
});
