import { readJson, route } from "@/lib/api/route";
import { expenseSchema } from "@/validators";
import { deleteExpense, updateExpense } from "@/services/expenses";

export const PUT = route({ feature: "expenses" }, async ({ req, params }) => {
  const input = expenseSchema.parse(await readJson(req));
  return { expense: await updateExpense(params.id, input) };
});

export const DELETE = route({ feature: "expenses" }, async ({ params }) => {
  await deleteExpense(params.id);
  return { ok: true };
});
