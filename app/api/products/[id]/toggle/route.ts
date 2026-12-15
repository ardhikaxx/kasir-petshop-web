import { route } from "@/lib/api/route";
import { toggleProduct } from "@/services/products";

export const POST = route({ feature: "products" }, async ({ params }) => ({ product: await toggleProduct(params.id) }));
