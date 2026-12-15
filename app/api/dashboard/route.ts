import { route } from "@/lib/api/route";
import { getDashboard } from "@/services/analytics";

export const GET = route({}, async () => getDashboard());
