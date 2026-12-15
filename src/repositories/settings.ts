import "server-only";
import { db, NODE, revisions, invalidateCache } from "./base";
import type { PaperSize, PrinterMode, StoreSettings } from "@/types";
import { nowISO } from "@/utils/date";

interface RawSetting {
  key?: string;
  value: string;
  created_at?: string;
  updated_at?: string;
}

export const DEFAULT_SETTINGS: Record<string, string> = {
  store_name: "Aurora Vetcare",
  store_phone: "",
  store_email: "",
  store_logo_url: "",
  paper_size: "58mm",
  printer_mode: "browser",
  printer_name: "",
  printer_ip: "192.168.1.100",
  printer_port: "9100",
  auto_cut: "true",
  cash_drawer: "false",
  receipt_footer: "Terima kasih telah berbelanja di Aurora Vetcare\nJaga kesehatan hewan peliharaan Anda",
  tax_enabled: "false",
  tax_percentage: "0",
  currency: "Rp",
  timezone: "Asia/Jakarta",
  default_min_stock: "5",
  feature_pin_hash: "", // diisi saat seeding (bcrypt)
};

const bool = (v: string | undefined, d = false) => (v === undefined ? d : v === "true");
const num = (v: string | undefined, d = 0) => {
  const n = Number(v);
  return v === undefined || v === "" || !Number.isFinite(n) ? d : n;
};

export function parseSettings(raw: Record<string, RawSetting> | null): StoreSettings {
  const r = (k: string): string | undefined => raw?.[k]?.value ?? DEFAULT_SETTINGS[k];
  return {
    store_name: r("store_name") || "Aurora Vetcare",
    store_phone: r("store_phone") ?? "",
    store_email: r("store_email") ?? "",
    store_address: raw?.store_address?.value ?? "",
    store_logo_url: r("store_logo_url") ?? "",
    paper_size: (r("paper_size") === "80mm" ? "80mm" : "58mm") as PaperSize,
    printer_mode: (["browser", "windows_raw", "network"].includes(r("printer_mode") ?? "") ? r("printer_mode") : "browser") as PrinterMode,
    printer_name: r("printer_name") ?? "",
    printer_ip: r("printer_ip") ?? "",
    printer_port: r("printer_port") || "9100",
    auto_cut: bool(r("auto_cut"), true),
    cash_drawer: bool(r("cash_drawer"), false),
    receipt_footer: r("receipt_footer") ?? "",
    tax_enabled: bool(r("tax_enabled")),
    tax_percentage: num(r("tax_percentage")),
    currency: r("currency") || "Rp",
    timezone: r("timezone") || "Asia/Jakarta",
    default_min_stock: num(r("default_min_stock"), 5),
    initial_capital: num(raw?.initial_capital?.value, 0),
  };
}

export const settingsRepo = {
  async raw(): Promise<Record<string, RawSetting> | null> {
    return db().get<Record<string, RawSetting>>(NODE.settings);
  },
  /** Pengaturan toko tanpa hash PIN. */
  async get(): Promise<StoreSettings> {
    return parseSettings(await this.raw());
  },
  async getPinRecord(): Promise<{ hash: string; version: string } | null> {
    const s = await db().get<RawSetting>(`${NODE.settings}/feature_pin_hash`);
    if (!s?.value) return null;
    return { hash: s.value, version: s.updated_at ?? "0" };
  },
  async setPinHash(hash: string): Promise<string> {
    const now = nowISO();
    const cur = await db().get<RawSetting>(`${NODE.settings}/feature_pin_hash`);
    await db().update({
      [`${NODE.settings}/feature_pin_hash`]: { key: "feature_pin_hash", value: hash, created_at: cur?.created_at ?? now, updated_at: now },
      ...revisions("settings"),
    });
    invalidateCache("settings");
    return now;
  },
  async update(partial: Partial<Record<string, string | number | boolean>>): Promise<void> {
    const now = nowISO();
    const raw = (await this.raw()) ?? {};
    const updates: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(partial)) {
      if (v === undefined || k === "feature_pin_hash") continue;
      updates[`${NODE.settings}/${k}`] = {
        key: k,
        value: String(v),
        created_at: raw[k]?.created_at ?? now,
        updated_at: now,
      };
    }
    Object.assign(updates, revisions("settings"));
    await db().update(updates);
    invalidateCache("settings");
  },
};
