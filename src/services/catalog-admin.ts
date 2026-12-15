import "server-only";
import { db, NODE, revisions, invalidateCache, chunk, withId } from "@/repositories/base";
import { categoryRepo, serviceRepo, productRepo } from "@/repositories/catalog";
import { releaseUnique, reserveUnique } from "@/repositories/unique";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { nowISO } from "@/utils/date";
import { paginate, slugify } from "@/utils/common";
import type { Category, Paginated, Service } from "@/types";
import type { ServiceInput } from "@/validators";

/* ---------------- Layanan jasa ---------------- */

export async function listServices(q: { q?: string; category_id?: string; page?: number; pageSize?: number }): Promise<Paginated<Service>> {
  const term = (q.q ?? "").trim().toLowerCase();
  let list = await serviceRepo.all();
  if (term) list = list.filter((s) => s.name.toLowerCase().includes(term) || s.code.toLowerCase().includes(term));
  if (q.category_id) list = list.filter((s) => s.category_id === (q.category_id === "none" ? null : q.category_id));
  list.sort((a, b) => a.code.localeCompare(b.code, "id", { numeric: true }));
  return paginate(list, q.page ?? 1, q.pageSize ?? 15);
}

export async function nextServiceCode(): Promise<string> {
  const all = await serviceRepo.all(true);
  let max = 0;
  for (const s of all) {
    const m = /^SRV-(\d+)$/i.exec(s.code);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `SRV-${String(max + 1).padStart(3, "0")}`;
}

async function assertServiceCategory(id?: string | null) {
  if (!id) return;
  const c = await categoryRepo.get(id);
  if (!c) throw badRequest("Kategori tidak ditemukan");
  if (c.type === "product") throw badRequest("Kategori tersebut hanya untuk produk fisik");
}

export async function createService(input: ServiceInput): Promise<Service> {
  const d = db();
  await assertServiceCategory(input.category_id);
  const id = d.newKey(NODE.services);
  if (!(await reserveUnique("service_code", input.code, id))) throw conflict(`Kode layanan "${input.code}" sudah digunakan`, "DUPLICATE_CODE");
  try {
    const now = nowISO();
    const svc: Service = {
      id,
      category_id: input.category_id ?? null,
      code: input.code,
      name: input.name,
      price: input.price,
      cost_price: input.cost_price,
      estimated_duration: input.estimated_duration,
      description: input.description,
      is_active: input.is_active,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    await d.update({ [`${NODE.services}/${id}`]: svc, ...revisions("services") });
    invalidateCache("services");
    return svc;
  } catch (e) {
    await releaseUnique("service_code", input.code, id);
    throw e;
  }
}

export async function updateService(id: string, input: ServiceInput): Promise<Service> {
  const existing = await serviceRepo.get(id);
  if (!existing || existing.deleted_at) throw notFound("Layanan");
  await assertServiceCategory(input.category_id);
  const codeChanged = existing.code !== input.code;
  if (codeChanged && !(await reserveUnique("service_code", input.code, id))) {
    throw conflict(`Kode layanan "${input.code}" sudah digunakan layanan lain`, "DUPLICATE_CODE");
  }
  const next: Service = {
    ...existing,
    category_id: input.category_id ?? null,
    code: input.code,
    name: input.name,
    price: input.price,
    cost_price: input.cost_price,
    estimated_duration: input.estimated_duration,
    description: input.description,
    is_active: input.is_active,
    updated_at: nowISO(),
  };
  await db().update({ [`${NODE.services}/${id}`]: next, ...revisions("services") });
  if (codeChanged) await releaseUnique("service_code", existing.code, id);
  invalidateCache("services");
  return next;
}

export async function toggleService(id: string): Promise<Service> {
  const existing = await serviceRepo.get(id);
  if (!existing || existing.deleted_at) throw notFound("Layanan");
  const next = { ...existing, is_active: !existing.is_active, updated_at: nowISO() };
  await db().update({ [`${NODE.services}/${id}`]: next, ...revisions("services") });
  invalidateCache("services");
  return next;
}

/** Soft delete: histori transaksi memakai snapshot sehingga tidak terpengaruh. */
export async function deleteService(id: string): Promise<void> {
  const existing = await serviceRepo.get(id);
  if (!existing) throw notFound("Layanan");
  const now = nowISO();
  await db().update({
    [`${NODE.services}/${id}`]: { ...existing, is_active: false, deleted_at: now, updated_at: now },
    ...revisions("services"),
  });
  await releaseUnique("service_code", existing.code, id);
  invalidateCache("services");
}

/* ---------------- Kategori ---------------- */

export interface CategoryRow extends Category {
  product_count: number;
  service_count: number;
}

export async function listCategories(q: { q?: string; page?: number; pageSize?: number }): Promise<Paginated<CategoryRow>> {
  const [cats, products, services] = await Promise.all([categoryRepo.all(), productRepo.all(), serviceRepoAllSafe()]);
  const pc = new Map<string, number>();
  const sc = new Map<string, number>();
  for (const p of products) if (p.category_id) pc.set(p.category_id, (pc.get(p.category_id) ?? 0) + 1);
  for (const s of services) if (s.category_id) sc.set(s.category_id, (sc.get(s.category_id) ?? 0) + 1);
  const term = (q.q ?? "").trim().toLowerCase();
  const rows: CategoryRow[] = cats
    .filter((c) => !term || c.name.toLowerCase().includes(term) || c.slug.includes(term))
    .map((c) => ({ ...c, product_count: pc.get(c.id) ?? 0, service_count: sc.get(c.id) ?? 0 }));
  return paginate(rows, q.page ?? 1, q.pageSize ?? 15);
}

const serviceRepoAllSafe = () => serviceRepo.all();

export async function createCategory(input: { name: string; slug?: string; type: Category["type"]; description?: string }): Promise<Category> {
  const d = db();
  const slug = slugify(input.slug?.trim() || input.name);
  if (!slug) throw badRequest("Slug tidak valid");
  const id = d.newKey(NODE.categories);
  if (!(await reserveUnique("slug", slug, id))) throw conflict(`Slug "${slug}" sudah digunakan kategori lain`, "DUPLICATE_SLUG");
  const now = nowISO();
  const cat: Category = { id, name: input.name, slug, type: input.type, description: input.description ?? "", created_at: now, updated_at: now };
  try {
    await d.update({ [`${NODE.categories}/${id}`]: cat, ...revisions("categories") });
  } catch (e) {
    await releaseUnique("slug", slug, id);
    throw e;
  }
  invalidateCache("categories");
  return cat;
}

export async function updateCategory(id: string, input: { name: string; slug?: string; type: Category["type"]; description?: string }): Promise<Category> {
  const existing = await categoryRepo.get(id);
  if (!existing) throw notFound("Kategori");
  const slug = slugify(input.slug?.trim() || input.name);
  if (!slug) throw badRequest("Slug tidak valid");
  const changed = slug !== existing.slug;
  if (changed && !(await reserveUnique("slug", slug, id))) throw conflict(`Slug "${slug}" sudah digunakan kategori lain`, "DUPLICATE_SLUG");
  const next: Category = { ...existing, id, name: input.name, slug, type: input.type, description: input.description ?? "", updated_at: nowISO() };
  await db().update({ [`${NODE.categories}/${id}`]: next, ...revisions("categories") });
  if (changed) await releaseUnique("slug", existing.slug, id);
  invalidateCache("categories");
  return next;
}

/** Hapus kategori; category_id produk & layanan terkait di-set null. */
export async function deleteCategory(id: string): Promise<{ products: number; services: number }> {
  const d = db();
  const existing = await categoryRepo.get(id);
  if (!existing) throw notFound("Kategori");
  const [prods, svcs] = await Promise.all([
    d.query(NODE.products, { orderBy: "category_id", equalTo: id }),
    d.query(NODE.services, { orderBy: "category_id", equalTo: id }),
  ]);
  const updates: Record<string, unknown> = { [`${NODE.categories}/${id}`]: null };
  for (const p of prods) updates[`${NODE.products}/${p.key}/category_id`] = null;
  for (const s of svcs) updates[`${NODE.services}/${s.key}/category_id`] = null;
  for (const part of chunk(Object.entries(updates), 400)) {
    await d.update({ ...Object.fromEntries(part), ...revisions("categories", "products", "services") });
  }
  await releaseUnique("slug", existing.slug, id);
  invalidateCache("categories", "products", "services");
  return { products: prods.length, services: svcs.length };
}

export { withId };
