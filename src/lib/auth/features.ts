import type { FeatureKey } from "@/types";

/** Pemetaan path halaman → fitur yang dilindungi PIN. Path lain (pos, dashboard, transactions) terbuka. */
const ROUTE_FEATURES: [string, FeatureKey][] = [
  ["/products", "products"],
  ["/categories", "categories"],
  ["/inventory", "inventory"],
  ["/services", "services"],
  ["/expenses", "expenses"],
  ["/reports", "reports"],
  ["/settings", "settings"],
  ["/backup", "backup"],
];

export function featureForPath(pathname: string): FeatureKey | null {
  for (const [prefix, feature] of ROUTE_FEATURES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return feature;
  }
  return null;
}

export const FEATURE_PATH: Record<FeatureKey, string> = {
  products: "/products",
  categories: "/categories",
  inventory: "/inventory",
  services: "/services",
  expenses: "/expenses",
  reports: "/reports",
  settings: "/settings",
  backup: "/backup",
};

export const SESSION_COOKIE = "aurora_session";
