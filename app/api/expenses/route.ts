import { intParam, readJson, route } from "@/lib/api/route";
import { expenseSchema } from "@/validators";
import { createExpense, listExpenses } from "@/services/expenses";
import type { ExpenseCategory, PaymentMethod } from "@/types";

export const GET = route({ feature: "expenses" }, async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  return listExpenses({
    q: sp.get("q") ?? "",
    category: (sp.get("category") ?? "") as ExpenseCategory | "",
    payment_method: (sp.get("payment_method") ?? "") as PaymentMethod | "",
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    page: intParam(sp.get("page"), 1),
    pageSize: 20,
  });
});

export const POST = route({ feature: "expenses" }, async ({ req }) => {
  const input = expenseSchema.parse(await readJson(req));
  return { expense: await createExpense(input) };
});
