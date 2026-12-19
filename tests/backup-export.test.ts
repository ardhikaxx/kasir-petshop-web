import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { resetMemoryDb } from "@/lib/db";
import { initializeDatabase, resetInitCache } from "@/services/init";
import { getPinVersion } from "@/services/pin";
import { encodeSession, SESSION_COOKIE } from "@/lib/auth/session";
import { createProduct } from "@/services/products";
import type { FeatureKey } from "@/types";
import { GET as exportCsvGet } from "../app/api/backup/export-csv/route";
import { GET as exportJsonGet } from "../app/api/backup/export-json/route";
import { GET as backupListGet } from "../app/api/backup/list/route";
import { POST as backupCreatePost } from "../app/api/backup/create/route";
import { GET as backupDownloadGet } from "../app/api/backup/download/[name]/route";
import { POST as backupRestorePost } from "../app/api/backup/restore/route";
import { GET as expensesExportGet } from "../app/api/expenses/export/route";
import { GET as reportsExportGet } from "../app/api/reports/export/route";

async function authedRequest(url: string, feature: FeatureKey, init?: { method?: string }) {
  const pv = (await getPinVersion())!;
  const token = encodeSession({ pin_unlocked_feature: feature, pv, at: Date.now() });
  const method = init?.method ?? "GET";
  const headers: Record<string, string> = {
    cookie: `${SESSION_COOKIE}=${token}`,
  };
  if (method !== "GET") {
    headers["x-requested-with"] = "aurora-fetch";
  }
  return new NextRequest(url, { method, headers });
}

describe("Backup & Export Routes (Local & Vercel)", () => {
  const prevVercel = process.env.VERCEL;

  beforeEach(async () => {
    resetMemoryDb();
    resetInitCache();
    await initializeDatabase();
    await createProduct({
      category_id: null,
      sku: "PRD-900001",
      barcode: "",
      name: "Pakan Kucing Uji",
      type: "Makanan",
      unit: "pack",
      cost_price: 20000,
      selling_price: 30000,
      stock: 5,
      min_stock: 1,
      description: "",
      is_active: true,
      record_initial_capital: true,
      initial_capital_total: 100000,
      initial_capital_category: "kulakan",
      initial_payment_method: "cash",
    });
  });

  afterEach(() => {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  });

  it("mengekspor CSV & JSON dengan status 200 tanpa error applySession (termasuk cookie sesi)", async () => {
    const emptyCtx = { params: Promise.resolve({}) };

    const csvProdRes = await exportCsvGet(
      await authedRequest("http://localhost:3000/api/backup/export-csv?type=products", "backup"),
      emptyCtx,
    );
    expect(csvProdRes.status).toBe(200);
    expect(csvProdRes.headers.get("content-type")).toContain("text/csv");
    expect(csvProdRes.headers.get("content-disposition")).toContain("attachment;");
    expect(csvProdRes.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=`);
    expect(await csvProdRes.text()).toContain("Pakan Kucing Uji");

    for (const csvType of ["transactions", "stock_movements", "capital_expenses"]) {
      const res = await exportCsvGet(
        await authedRequest(`http://localhost:3000/api/backup/export-csv?type=${csvType}`, "backup"),
        emptyCtx,
      );
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/csv");
      expect(res.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=`);
    }

    const jsonRes = await exportJsonGet(
      await authedRequest("http://localhost:3000/api/backup/export-json", "backup"),
      emptyCtx,
    );
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.headers.get("content-type")).toContain("application/json");
    expect(jsonRes.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=`);
    const parsed = JSON.parse(await jsonRes.text());
    expect(parsed.counts.products).toBe(1);

    const expCsvRes = await expensesExportGet(
      await authedRequest("http://localhost:3000/api/expenses/export", "expenses"),
      emptyCtx,
    );
    expect(expCsvRes.status).toBe(200);
    expect(expCsvRes.headers.get("content-type")).toContain("text/csv");

    const repCsvRes = await reportsExportGet(
      await authedRequest("http://localhost:3000/api/reports/export?from=2026-12-01&to=2026-12-31", "reports"),
      emptyCtx,
    );
    expect(repCsvRes.status).toBe(200);
    expect(repCsvRes.headers.get("content-type")).toContain("text/csv");
  });

  it("mendukung create, list, dan download arsip backup pada mode Vercel (tanpa filesystem lokal)", async () => {
    process.env.VERCEL = "1";
    const emptyCtx = { params: Promise.resolve({}) };

    const list1 = await backupListGet(
      await authedRequest("http://localhost:3000/api/backup/list", "backup"),
      emptyCtx,
    );
    expect(list1.status).toBe(200);
    const list1Body = await list1.json();
    expect(list1Body.files).toEqual([]);
    expect(list1Body.storage).toBe("cloud");

    const created = await backupCreatePost(
      await authedRequest("http://localhost:3000/api/backup/create", "backup", { method: "POST" }),
      emptyCtx,
    );
    expect(created.status).toBe(200);
    const createdBody = await created.json();
    expect(createdBody.filename).toMatch(/^backup-\d{8}-\d{6}\.json$/);

    const list2 = await backupListGet(
      await authedRequest("http://localhost:3000/api/backup/list", "backup"),
      emptyCtx,
    );
    const list2Body = await list2.json();
    expect(list2Body.files.length).toBe(1);
    expect(list2Body.files[0].filename).toBe(createdBody.filename);

    const dl = await backupDownloadGet(
      await authedRequest(`http://localhost:3000/api/backup/download/${createdBody.filename}`, "backup"),
      { params: Promise.resolve({ name: createdBody.filename }) },
    );
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-disposition")).toContain(createdBody.filename);
    const snapText = await dl.text();
    const snap = JSON.parse(snapText);
    expect(snap.counts.products).toBe(1);

    // Restore di mode Vercel juga harus berhasil dan membuat arsip pre-restore di cloud
    const pv = (await getPinVersion())!;
    const token = encodeSession({ pin_unlocked_feature: "backup", pv, at: Date.now() });
    const form = new FormData();
    form.append("file", new File([snapText], createdBody.filename, { type: "application/json" }));
    const restoreReq = new NextRequest("http://localhost:3000/api/backup/restore", {
      method: "POST",
      headers: {
        cookie: `${SESSION_COOKIE}=${token}`,
        "x-requested-with": "aurora-fetch",
      },
      body: form,
    });
    const restoreRes = await backupRestorePost(restoreReq, emptyCtx);
    expect(restoreRes.status).toBe(200);
    const restoreBody = await restoreRes.json();
    expect(restoreBody.safety_backup).toMatch(/^pre-restore-\d{8}-\d{6}\.json$/);
    expect(restoreBody.counts.products).toBe(1);
  });
});
