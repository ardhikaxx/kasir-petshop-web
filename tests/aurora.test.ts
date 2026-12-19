import { describe, it, expect, beforeEach } from "vitest";
import { calculateTotals, resolvePayment, grossProfit } from "@/lib/calc";
import { buildPeriodSummary } from "@/lib/reports";
import { resetMemoryDb } from "@/lib/db";
import { initializeDatabase, resetInitCache } from "@/services/init";
import {
  bulkRecordInitialCapital,
  createProduct,
  getProductInitialCapitalStatus,
  initialExpenseId,
  listUnrecordedInitialCapital,
  recordProductInitialCapital,
} from "@/services/products";
import { createService } from "@/services/catalog-admin";
import { checkout } from "@/services/checkout";
import { cancelTransaction } from "@/services/void";
import { buildSnapshot, restoreFromJsonText } from "@/services/backup";
import { productRepo } from "@/repositories/catalog";
import { expenseRepo } from "@/repositories/ledger";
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
      initial_capital_category: "kulakan",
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

describe("Modal Stok Awal: Catat Susulan, Anti-Dobel & Rekap Massal", () => {
  beforeEach(async () => {
    resetMemoryDb();
    resetInitCache();
    await initializeDatabase();
  });

  it("mencatat susulan per produk berdasarkan stok awal tanpa mengubah stok & menolak duplikasi", async () => {
    const prod = await createProduct({
      category_id: null,
      sku: "PRD-100001",
      barcode: "",
      name: "Royal Canin 2kg",
      type: "Makanan",
      unit: "pack",
      cost_price: 100000,
      selling_price: 130000,
      stock: 10,
      min_stock: 2,
      description: "",
      is_active: true,
      record_initial_capital: false,
      initial_capital_category: "kulakan",
      initial_payment_method: "cash",
    });

    // Jual 4 unit agar stok tersisa 6
    await checkout({
      idempotency_key: "idem-retro-sale-0001",
      items: [{ kind: "product", id: prod.id, quantity: 4 }],
      discount_type: "none",
      discount_value: 0,
      payment_method: "cash",
      payment_amount: 600000,
    });
    const afterSale = (await productRepo.get(prod.id))!;
    expect(afterSale.stock).toBe(6);

    // Status modal stok awal tetap menyarankan stok awal (10 × 100.000 = 1.000.000), bukan stok sisa (6)
    const beforeStatus = await getProductInitialCapitalStatus(afterSale);
    expect(beforeStatus.recorded).toBe(false);
    expect(beforeStatus.source).toBe("initial_movement");
    expect(beforeStatus.suggested_quantity).toBe(10);
    expect(beforeStatus.suggested_amount).toBe(1_000_000);

    // Catat susulan: stok tetap 6 dan catatan masuk ke capital_expenses
    const res = await recordProductInitialCapital(prod.id, {
      action: "record",
      expense_date: "2026-12-15",
      amount: 1_000_000,
      category: "kulakan",
      payment_method: "transfer",
      notes: "",
    });
    expect(res.status.recorded).toBe(true);
    expect(res.expense?.id).toBe(initialExpenseId(prod.id));
    expect((await productRepo.get(prod.id))?.stock).toBe(6);

    const saved = await expenseRepo.get(initialExpenseId(prod.id));
    expect(saved?.amount).toBe(1_000_000);
    expect(saved?.category).toBe("kulakan");
    expect(saved?.payment_method).toBe("transfer");

    // Percobaan catat ulang harus ditolak (anti-dobel)
    await expect(
      recordProductInitialCapital(prod.id, {
        action: "record",
        expense_date: "2026-12-15",
        amount: 1_000_000,
        category: "kulakan",
        payment_method: "cash",
        notes: "",
      }),
    ).rejects.toThrow(/sudah tercatat/i);
  });

  it("mendukung skip/unskip, rekap massal idempoten, dan tidak menyentuh produk yang sudah tercatat", async () => {
    const pAlready = await createProduct({
      category_id: null,
      sku: "PRD-200001",
      barcode: "",
      name: "Sudah Tercatat",
      type: "Makanan",
      unit: "pcs",
      cost_price: 20000,
      selling_price: 30000,
      stock: 5,
      min_stock: 1,
      description: "",
      is_active: true,
      record_initial_capital: true,
      initial_capital_total: 100000,
      initial_capital_category: "modal_awal",
      initial_payment_method: "transfer",
    });
    const pForgot1 = await createProduct({
      category_id: null,
      sku: "PRD-200002",
      barcode: "",
      name: "Terlupa Satu",
      type: "Pasir",
      unit: "karung",
      cost_price: 40000,
      selling_price: 55000,
      stock: 3,
      min_stock: 1,
      description: "",
      is_active: true,
      record_initial_capital: false,
      initial_capital_category: "kulakan",
      initial_payment_method: "cash",
    });
    const pForgot2 = await createProduct({
      category_id: null,
      sku: "PRD-200003",
      barcode: "",
      name: "Terlupa Dua",
      type: "Mainan",
      unit: "pcs",
      cost_price: 15000,
      selling_price: 25000,
      stock: 4,
      min_stock: 1,
      description: "",
      is_active: true,
      record_initial_capital: false,
      initial_capital_category: "kulakan",
      initial_payment_method: "cash",
    });

    // Pastikan kategori modal_awal tersimpan pada pAlready
    expect((await expenseRepo.get(initialExpenseId(pAlready.id)))?.category).toBe("modal_awal");

    // Rekap awal hanya memuat pForgot1 dan pForgot2
    const unrec1 = await listUnrecordedInitialCapital();
    expect(unrec1.count).toBe(2);
    expect(unrec1.total_amount).toBe(120000 + 60000);
    expect(unrec1.items.map((i) => i.product_id).sort()).toEqual([pForgot1.id, pForgot2.id].sort());

    // Catat massal: pForgot1 dicatat, pForgot2 diabaikan, pAlready dikirim tapi harus dilewati tanpa menimpa
    const bulk1 = await bulkRecordInitialCapital({
      items: [
        { product_id: pForgot1.id },
        { product_id: pAlready.id, amount: 999999 },
      ],
      skip_product_ids: [pForgot2.id],
      category: "kulakan",
      payment_method: "qris",
      date_mode: "custom",
      expense_date: "2026-12-16",
      notes: "",
    });
    expect(bulk1.recorded_count).toBe(1);
    expect(bulk1.skipped_existing_count).toBe(1);
    expect(bulk1.ignored_count).toBe(1);
    expect(bulk1.total_amount).toBe(120000);

    // Catatan lama pAlready TIDAK tertimpa
    expect((await expenseRepo.get(initialExpenseId(pAlready.id)))?.amount).toBe(100000);
    // Stok semua produk tidak berubah
    expect((await productRepo.get(pForgot1.id))?.stock).toBe(3);
    expect((await productRepo.get(pForgot2.id))?.stock).toBe(4);

    // Daftar pengingat sekarang kosong (pForgot1 tercatat, pForgot2 di-skip)
    expect((await listUnrecordedInitialCapital()).count).toBe(0);

    // Unskip pForgot2 memunculkannya kembali di pengingat
    await recordProductInitialCapital(pForgot2.id, { action: "unskip" });
    const unrec2 = await listUnrecordedInitialCapital();
    expect(unrec2.count).toBe(1);
    expect(unrec2.items[0].product_id).toBe(pForgot2.id);
  });
});
