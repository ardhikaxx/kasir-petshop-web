import { intParam, route } from "@/lib/api/route";
import { listTransactions } from "@/services/analytics";
import type { PaymentMethod, TransactionStatus } from "@/types";

export const GET = route({}, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  return listTransactions({
    q: sp.get("q") ?? "",
    payment_method: (sp.get("payment_method") ?? "") as PaymentMethod | "",
    status: (sp.get("status") ?? "") as TransactionStatus | "",
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    page: intParam(sp.get("page"), 1),
    pageSize: 15,
  });
});
