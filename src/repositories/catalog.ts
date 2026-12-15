import "server-only";
import { db, NODE, withId, cached } from "./base";
import type { Category, Product, Service } from "@/types";

type RawProduct = Product & { applied_ops?: unknown };

export function normalizeProduct(p: RawProduct, id?: string): Product {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { applied_ops, ...rest } = p;
  return {
    ...rest,
    id: p.id ?? id ?? "",
    category_id: p.category_id ?? null,
    barcode: p.barcode ?? "",
    description: p.description ?? "",
    cost_price: Number(p.cost_price) || 0,
    selling_price: Number(p.selling_price) || 0,
    stock: Number(p.stock) || 0,
    min_stock: Number(p.min_stock) || 0,
    is_active: p.is_active !== false,
    deleted_at: p.deleted_at ?? null,
  };
}

export function normalizeService(s: Service, id?: string): Service {
  return {
    ...s,
    id: s.id ?? id ?? "",
    category_id: s.category_id ?? null,
    description: s.description ?? "",
    price: Number(s.price) || 0,
    cost_price: Number(s.cost_price) || 0,
    estimated_duration: Number(s.estimated_duration) || 0,
    is_active: s.is_active !== false,
    deleted_at: s.deleted_at ?? null,
  };
}

export const productRepo = {
  async all(includeDeleted = false): Promise<Product[]> {
    const raw = await cached("products:all", 1500, () => db().get<Record<string, RawProduct>>(NODE.products));
    const list = withId(raw).map((p) => normalizeProduct(p as RawProduct, p.id));
    return includeDeleted ? list : list.filter((p) => !p.deleted_at);
  },
  async get(id: string): Promise<Product | null> {
    const raw = await db().get<RawProduct>(`${NODE.products}/${id}`);
    return raw ? normalizeProduct(raw, id) : null;
  },
  async getMany(ids: string[]): Promise<Map<string, Product>> {
    const uniq = [...new Set(ids)];
    const out = new Map<string, Product>();
    await Promise.all(
      uniq.map(async (id) => {
        const p = await this.get(id);
        if (p) out.set(id, p);
      }),
    );
    return out;
  },
};

export const serviceRepo = {
  async all(includeDeleted = false): Promise<Service[]> {
    const raw = await cached("services:all", 1500, () => db().get<Record<string, Service>>(NODE.services));
    const list = withId(raw).map((s) => normalizeService(s as Service, s.id));
    return includeDeleted ? list : list.filter((s) => !s.deleted_at);
  },
  async get(id: string): Promise<Service | null> {
    const raw = await db().get<Service>(`${NODE.services}/${id}`);
    return raw ? normalizeService(raw, id) : null;
  },
};

export const categoryRepo = {
  async all(): Promise<Category[]> {
    const raw = await cached("categories:all", 1500, () => db().get<Record<string, Category>>(NODE.categories));
    return withId(raw)
      .map((c) => ({ ...c, description: c.description ?? "" }) as Category)
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  },
  async get(id: string): Promise<Category | null> {
    return db().get<Category>(`${NODE.categories}/${id}`);
  },
};
