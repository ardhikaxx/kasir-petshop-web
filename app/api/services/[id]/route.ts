import { readJson, route } from "@/lib/api/route";
import { serviceSchema } from "@/validators";
import { deleteService, updateService } from "@/services/catalog-admin";
import { categoryRepo, serviceRepo } from "@/repositories/catalog";
import { notFound } from "@/lib/errors";

export const GET = route({ feature: "services" }, async ({ params }) => {
  const service = await serviceRepo.get(params.id);
  if (!service || service.deleted_at) throw notFound("Layanan");
  return { service, categories: await categoryRepo.all() };
});

export const PUT = route({ feature: "services" }, async ({ req, params }) => {
  const input = serviceSchema.parse(await readJson(req));
  return { service: await updateService(params.id, input) };
});

export const DELETE = route({ feature: "services" }, async ({ params }) => {
  await deleteService(params.id);
  return { ok: true };
});
