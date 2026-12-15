import { route } from "@/lib/api/route";
import { toggleService } from "@/services/catalog-admin";

export const POST = route({ feature: "services" }, async ({ params }) => ({ service: await toggleService(params.id) }));
