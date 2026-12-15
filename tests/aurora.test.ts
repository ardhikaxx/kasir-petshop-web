import { describe, it, expect, beforeEach } from "vitest";
import { calculateTotals, resolvePayment, grossProfit } from "@/lib/calc";
import { buildPeriodSummary } from "@/lib/reports";
import { resetMemoryDb } from "@/lib/db";
import { initializeDatabase, resetInitCache } from "@/services/init";
import { createProduct } from "@/services/products";
import { createService } from "@/services/catalog-admin";
import { checkout } from "@/services/checkout";
import { cancelTransaction } from "@/services/void";
import { buildSnapshot, restoreFromJsonText } from "@/services/backup";
import { productRepo } from "@/repositories/catalog";
import type { CapitalExpense, Transaction } from "@/types";

describe("Kalkulasi Keuangan & Pajak", () => {
  it("menghitung subtotal, diskon persen, pajak, dan laba kotor dengan benar", () => {
    const res = calculateTotals({
      lines: [
        { unit_price: 50000, cost_price: 30000, quantity: 2 },
        { unit_price: 20000, cost_price: 10000, quantity: 1 },
      ],
      discount_type: "percentage",
      discount_value: 10,
      tax_enabled: true,
      tax_percentage: 11,
    });
    expect(res.subtotal).toBe(120000);
    expect(res.discount_amount).toBe(12000);
    expect(res.tax_base).toBe(108000);
    expect(res.tax_amount).toBe(11880);
    expect(res.grand_total).toBe(119880);
    expect(res.total_cost).toBe(70000);
    expect(res.gross_profit).toBe(38000); // (119880 - 11880) - 70000
  });

  it("menghitung kembalian tunai dan menolak pembayaran kurang", () => {
    expect(resolvePayment("cash", 50000, 100000)).toEqual({ payment_amount: 100000, change_amount: 50000 });
    expect(() => resolvePayment("cash", 50000, 40000)).toThrow();
    expect(resolvePayment("qris", 50000, 0)).toEqual({ payment_amount: 50000, change_amount: 0 });
  });
});

describe("Laporan: Cancelled & Kulakan", () => {
  it("tidak menghitung transaksi cancelled dan tidak mengurangi laba bersih dengan kulakan", () => {
    const txns: Transaction[] = [
      {
        id: "t1",
        transaction_number: "PET-20261215-0001",
        transaction_date: "2026-12-15T05:00:00.000Z",
        subtotal: 100000,
        discount_type: "none",
        discount_value: 0,
        discount_amount: 0,
        tax_percentage: 0,
        tax_amount: 0,
        grand_total: 100000,
        total_cost: 60000,
        payment_method: "cash",
        payment_amount: 100000,
        change_amount: 0,
        status: "completed",
        cashier_name: "Kasir Aurora",
        item_count: 1,
        created_at: "2026-12-15T05:00:00.000Z",
        updated_at: "2026-12-15T05:00:00.000Z",
      },
      {
        id: "t2",
        transaction_number: "PET-20261215-0002",
        transaction_date: "2026-12-15T06:00:00.000Z",
        subtotal: 200000,
        discount_type: "none",
        discount_value: 0,
        discount_amount: 0,
        tax_percentage: 0,
        tax_amount: 0,
        grand_total: 200000,
        total_cost: 100000,
        payment_method: "qris",
        payment_amount: 200000,
        change_amount: 0,
        status: "cancelled",
        cashier_name: "Kasir Aurora",
        item_count: 1,
        created_at: "2026-12-15T06:00:00.000Z",
        updated_at: "2026-12-15T06:00:00.000Z",
      },
    ];
    const expenses: CapitalExpense[] = [
      {
        id: "e1",
        expense_date: "2026-12-15T04:00:00.000Z",
        category: "kulakan",
        title: "Kulakan Makanan",
        amount: 500000,
        payment_method: "transfer",
        created_at: "2026-12-15T04:00:00.000Z",
        updated_at: "2026-12-15T04:00:00.000Z",
      },
      {
        id: "e2",
        expense_date: "2026-12-15T04:30:00.000Z",
        category: "operasional",
        title: "Listrik",
        amount: 15000,
        payment_method: "cash",
        created_at: "2026-12-15T04:30:00.000Z",
        updated_at: "2026-12-15T04:30:00.000Z",
      },
    ];

    const s = buildPeriodSummary(txns, expenses);
    expect(s.transaction_count).toBe(1);
    expect(s.omzet).toBe(100000);
    expect(s.gross_profit).toBe(40000);
    expect(s.capital_out).toBe(515000);
    expect(s.operating_expense).toBe(15000);
    expect(s.net_profit).toBe(25000); // 40000 - 15000 (kulakan tidak mengurangi laba bersih)
    expect(grossProfit(txns[0])).toBe(40000);
  });
});

describe("Checkout, Idempotency, Void & Backup/Restore", () => {
  beforeEach(async () => {
    resetMemoryDb();
    resetInitCache();
    await initializeDatabase();
  });

  it("memproses checkout, mencegah double-checkout, membatalkan transaksi (void), dan restore backup", async () => {
    const prod = await createProduct({
      category_id: null,
      sku: "PRD-000001",
      barcode: "8990001",
      name: "Whiskas 1kg",
      type: "Makanan",
      unit: "pack",
      cost_price: 25000,
      selling_price: 35000,
      stock: 10,
      min_stock: 2,
      description: "",
      is_active: true,
      record_initial_capital: false,
      initial_payment_method: "cash",
    });
    const svc = await createService({
      category_id: null,
      code: "SRV-001",
      name: "Grooming Kucing",
      price: 75000,
      cost_price: 20000,
      estimated_duration: 60,
      description: "",
      is_active: true,
    });

    const req = {
      idempotency_key: "idem-test-12345678",
      items: [
        { kind: "product" as const, id: prod.id, quantity: 3 },
        { kind: "service" as const, id: svc.id, quantity: 1 },
      ],
      discount_type: "none" as const,
      discount_value: 0,
      payment_method: "cash" as const,
      payment_amount: 200000,
    };

    const r1 = await checkout(req);
    expect(r1.replayed).toBe(false);
    expect(r1.transaction.grand_total).toBe(180000);
    expect(r1.transaction.change_amount).toBe(20000);
    expect((await productRepo.get(prod.id))?.stock).toBe(7);

    // Idempotency replay: stok tidak boleh terpotong dua kali
    const r2 = await checkout(req);
    expect(r2.replayed).toBe(true);
    expect(r2.transaction.id).toBe(r1.transaction.id);
    expect((await productRepo.get(prod.id))?.stock).toBe(7);

    // Backup snapshot sebelum void
    const snap = await buildSnapshot(false);
    expect(snap.counts.products).toBe(1);
    expect(snap.counts.transactions).toBe(1);

    // Void transaksi: stok kembali ke 10
    const voided = await cancelTransaction(r1.transaction.id, "Salah input");
    expect(voided.transaction.status).toBe("cancelled");
    expect((await productRepo.get(prod.id))?.stock).toBe(10);

    // Void ulang harus ditolak
    await expect(cancelTransaction(r1.transaction.id, "Ulang")).rejects.toThrow();

    // Restore dari snapshot: stok kembali ke 7 (kondisi saat snapshot)
    await restoreFromJsonText(JSON.stringify(snap));
    expect((await productRepo.get(prod.id))?.stock).toBe(7);
  });
});
