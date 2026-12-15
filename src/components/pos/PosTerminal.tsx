"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  Camera,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  PET_TYPES,
  type DiscountType,
  type PaymentMethod,
  type Product,
  type Service,
  type StoreSettings,
  type TransactionDetail,
} from "@/types";
import { apiGet, apiPost } from "@/lib/api/client";
import { subscribeRevisions } from "@/lib/firebase";
import { calculateTotals } from "@/lib/calc";
import { stockStatus } from "@/lib/stock";
import { formatRupiah } from "@/utils/money";
import { toast, confirmDialog } from "@/lib/toast";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Badge, EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { CameraScannerModal } from "./CameraScannerModal";
import { ReceiptPreview } from "@/components/common/ReceiptPreview";

interface CatalogCategory {
  id: string;
  name: string;
  type: "product" | "service" | "all";
  slug: string;
}

interface CartLine {
  kind: "product" | "service";
  id: string;
  name: string;
  code: string;
  unit_price: number;
  cost_price: number;
  quantity: number;
  max_stock: number | null; // null untuk layanan
  unit?: string;
}

export function PosTerminal() {
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filter & pencarian lokal
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [itemTab, setItemTab] = useState<"all" | "product" | "service">("all");
  const [categoryId, setCategoryId] = useState<string>("all");

  // Barcode
  const barcodeRef = useRef<HTMLInputElement | null>(null);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);

  // Keranjang
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountType, setDiscountType] = useState<DiscountType>("none");
  const [discountValue, setDiscountValue] = useState<number>(0);

  // Pelanggan & hewan (opsional)
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [petName, setPetName] = useState("");
  const [petType, setPetType] = useState("");
  const [txNotes, setTxNotes] = useState("");

  // Pembayaran
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentNotes, setPaymentNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const idempotencyRef = useRef<string>("");

  // Hasil transaksi berhasil
  const [receiptData, setReceiptData] = useState<(TransactionDetail & { settings: StoreSettings }) | null>(null);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await apiGet<{
        products: Product[];
        services: Service[];
        categories: CatalogCategory[];
        settings: StoreSettings;
      }>("/api/pos/catalog");
      setProducts(res.products);
      setServices(res.services);
      setCategories(res.categories);
      setSettings(res.settings);
      setError("");
    } catch (e) {
      setError((e as Error).message || "Gagal memuat katalog POS");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    const unsub = subscribeRevisions(["products", "services", "categories", "settings"], () => {
      loadCatalog();
    });
    return () => unsub();
  }, [loadCatalog]);

  // Debounce pencarian lokal 200ms
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim().toLowerCase()), 200);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Auto-focus kolom barcode saat awal buka
  useEffect(() => {
    if (!loading) barcodeRef.current?.focus();
  }, [loading]);

  const currency = settings?.currency || "Rp";

  const totals = useMemo(() => {
    try {
      return calculateTotals({
        lines: cart.map((c) => ({ unit_price: c.unit_price, quantity: c.quantity, cost_price: c.cost_price })),
        discount_type: discountType,
        discount_value: discountValue,
        tax_enabled: settings?.tax_enabled ?? false,
        tax_percentage: settings?.tax_percentage ?? 0,
      });
    } catch {
      return calculateTotals({
        lines: cart.map((c) => ({ unit_price: c.unit_price, quantity: c.quantity, cost_price: c.cost_price })),
        discount_type: "none",
        discount_value: 0,
        tax_enabled: settings?.tax_enabled ?? false,
        tax_percentage: settings?.tax_percentage ?? 0,
      });
    }
  }, [cart, discountType, discountValue, settings]);

  const addProductToCart = useCallback((p: Product) => {
    if (p.stock <= 0) {
      toast.error(`Stok "${p.name}" habis`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.kind === "product" && x.id === p.id);
      if (idx >= 0) {
        const cur = prev[idx];
        if (cur.quantity + 1 > p.stock) {
          toast.error(`Stok "${p.name}" hanya tersisa ${p.stock}`);
          return prev;
        }
        const next = [...prev];
        next[idx] = { ...cur, quantity: cur.quantity + 1, max_stock: p.stock };
        return next;
      }
      return [
        ...prev,
        {
          kind: "product",
          id: p.id,
          name: p.name,
          code: p.sku,
          unit_price: p.selling_price,
          cost_price: p.cost_price,
          quantity: 1,
          max_stock: p.stock,
          unit: p.unit,
        },
      ];
    });
  }, []);

  const addServiceToCart = useCallback((s: Service) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.kind === "service" && x.id === s.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          kind: "service",
          id: s.id,
          name: s.name,
          code: s.code,
          unit_price: s.price,
          cost_price: s.cost_price,
          quantity: 1,
          max_stock: null,
        },
      ];
    });
  }, []);

  const handleBarcodeMatch = useCallback(
    (code: string) => {
      const clean = code.trim();
      if (!clean) return;
      const found = products.find((p) => (p.barcode ?? "").trim() === clean || p.sku.trim() === clean);
      if (!found) {
        toast.error(`Barcode "${clean}" tidak ditemukan`);
        return;
      }
      addProductToCart(found);
      toast.success(`Ditambahkan: ${found.name}`);
    },
    [products, addProductToCart],
  );

  const openPaymentModal = useCallback(() => {
    if (cart.length === 0) {
      toast.info("Keranjang masih kosong");
      return;
    }
    idempotencyRef.current = crypto.randomUUID();
    setPaymentMethod("cash");
    setPaymentAmount(totals.grand_total);
    setPaymentNotes("");
    setPayModalOpen(true);
  }, [cart.length, totals.grand_total]);

  const handleClearCart = useCallback(async () => {
    if (cart.length === 0) return;
    const ok = await confirmDialog({
      title: "Kosongkan Keranjang?",
      text: "Seluruh item di keranjang akan dihapus.",
      confirmText: "Ya, Kosongkan",
      danger: true,
    });
    if (ok) {
      setCart([]);
      setDiscountType("none");
      setDiscountValue(0);
    }
  }, [cart.length]);

  // Keyboard shortcuts: F2, F4, F8
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        barcodeRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        openPaymentModal();
      } else if (e.key === "F8") {
        e.preventDefault();
        handleClearCart();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openPaymentModal, handleClearCart]);

  const updateQty = (kind: "product" | "service", id: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((x) => !(x.kind === kind && x.id === id)));
      return;
    }
    setCart((prev) =>
      prev.map((x) => {
        if (x.kind !== kind || x.id !== id) return x;
        if (x.max_stock !== null && qty > x.max_stock) {
          toast.error(`Maksimal stok tersedia: ${x.max_stock}`);
          return { ...x, quantity: x.max_stock };
        }
        return { ...x, quantity: qty };
      }),
    );
  };

  const handleCheckout = async () => {
    if (submitting || cart.length === 0) return;
    if (paymentMethod === "cash" && paymentAmount < totals.grand_total) {
      toast.error("Nominal uang diterima kurang dari total tagihan");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiPost<TransactionDetail & { settings: StoreSettings }>("/api/pos/checkout", {
        idempotency_key: idempotencyRef.current || crypto.randomUUID(),
        items: cart.map((c) => ({ kind: c.kind, id: c.id, quantity: c.quantity })),
        discount_type: discountType,
        discount_value: discountValue,
        payment_method: paymentMethod,
        payment_amount: paymentMethod === "cash" ? paymentAmount : totals.grand_total,
        payment_notes: paymentNotes,
        customer_name: customerName,
        pet_name: petName,
        pet_type: petType,
        notes: txNotes,
      });
      setPayModalOpen(false);
      setCart([]);
      setDiscountType("none");
      setDiscountValue(0);
      setCustomerName("");
      setPetName("");
      setPetType("");
      setTxNotes("");
      setReceiptData(res);
      toast.success(`Transaksi ${res.transaction.transaction_number} berhasil!`);
      loadCatalog();
    } catch (e) {
      toast.error((e as Error).message || "Gagal memproses transaksi");
    } finally {
      setSubmitting(false);
    }
  };

  const filteredProducts = useMemo(() => {
    if (itemTab === "service") return [];
    return products.filter((p) => {
      if (categoryId !== "all" && p.category_id !== categoryId) return false;
      if (!debouncedSearch) return true;
      return (
        p.name.toLowerCase().includes(debouncedSearch) ||
        p.sku.toLowerCase().includes(debouncedSearch) ||
        (p.barcode ?? "").toLowerCase().includes(debouncedSearch)
      );
    });
  }, [products, itemTab, categoryId, debouncedSearch]);

  const filteredServices = useMemo(() => {
    if (itemTab === "product") return [];
    return services.filter((s) => {
      if (categoryId !== "all" && s.category_id !== categoryId) return false;
      if (!debouncedSearch) return true;
      return s.name.toLowerCase().includes(debouncedSearch) || s.code.toLowerCase().includes(debouncedSearch);
    });
  }, [services, itemTab, categoryId, debouncedSearch]);

  const totalItemsInCart = cart.reduce((s, c) => s + c.quantity, 0);
  const cashChange = paymentMethod === "cash" ? Math.max(0, paymentAmount - totals.grand_total) : 0;

  if (loading) return <LoadingSkeleton rows={8} />;
  if (error) return <ErrorState message={error} onRetry={loadCatalog} />;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Panel Kiri: Katalog Produk & Layanan */}
      <div className="lg:col-span-7 xl:col-span-8 space-y-3">
        {/* Baris Pencarian & Scanner */}
        <div className="rounded-xl border border-[#E6DDD6] bg-white p-3.5 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#75625C]" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama produk, SKU, kode layanan..."
                className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-[#FAF8F5] pl-9 pr-3 text-sm focus:border-[#8C5647] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C5647]" />
                <input
                  ref={barcodeRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleBarcodeMatch(barcodeInput);
                      setBarcodeInput("");
                    }
                  }}
                  placeholder="Scan barcode (F2) + Enter"
                  className="h-10 w-full rounded-lg border border-[#DDD2C9] bg-[#FAF8F5] pl-9 pr-3 font-mono text-xs focus:border-[#8C5647] focus:bg-white focus:outline-none"
                />
              </div>
              <Button variant="outline" size="md" onClick={() => setScannerOpen(true)} title="Scan dengan Kamera">
                <Camera className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Tab Jenis & Kategori */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["all", "Semua Item"],
                ["product", "Produk Fisik"],
                ["service", "Layanan Jasa"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setItemTab(k)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  itemTab === k ? "bg-[#8C5647] text-white" : "bg-[#FAF8F5] text-[#2D1E1A] hover:bg-[#EFE8E2]"
                }`}
              >
                {label}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-[#E6DDD6]" />
            <button
              type="button"
              onClick={() => setCategoryId("all")}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                categoryId === "all" ? "bg-[#B58476] text-white" : "bg-[#FAF8F5] text-[#75625C] hover:bg-[#EFE8E2]"
              }`}
            >
              Semua Kategori
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(c.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  categoryId === c.id ? "bg-[#B58476] text-white" : "bg-[#FAF8F5] text-[#75625C] hover:bg-[#EFE8E2]"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Grid Katalog */}
        {filteredProducts.length === 0 && filteredServices.length === 0 ? (
          <EmptyState
            title="Item tidak ditemukan"
            description="Coba kata kunci lain atau tambahkan produk/layanan baru di menu Manajemen."
          />
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((p) => {
              const st = stockStatus(p);
              const disabled = st === "out";
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => addProductToCart(p)}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                    disabled
                      ? "cursor-not-allowed border-[#E6DDD6] bg-stone-50 opacity-60"
                      : "cursor-pointer border-[#E6DDD6] bg-white hover:border-[#8C5647] hover:shadow-xs"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] text-[#75625C]">{p.sku}</span>
                      {st === "available" && <Badge tone="green">Stok: {p.stock}</Badge>}
                      {st === "low" && <Badge tone="yellow">Menipis: {p.stock}</Badge>}
                      {st === "out" && <Badge tone="red">Habis</Badge>}
                    </div>
                    <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold text-[#2D1E1A]">{p.name}</h3>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-t border-[#F3EEE9] pt-2">
                    <span className="text-sm font-bold text-[#8C5647]">{formatRupiah(p.selling_price, currency)}</span>
                    <span className="text-[11px] text-[#75625C]">/ {p.unit}</span>
                  </div>
                </button>
              );
            })}

            {filteredServices.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => addServiceToCart(s)}
                className="flex cursor-pointer flex-col justify-between rounded-xl border border-[#E6DDD6] bg-white p-3.5 text-left transition-all hover:border-[#8C5647] hover:shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#75625C]">{s.code}</span>
                    <Badge tone="blue">Layanan Jasa</Badge>
                  </div>
                  <h3 className="mt-1.5 line-clamp-2 text-sm font-semibold text-[#2D1E1A]">{s.name}</h3>
                </div>
                <div className="mt-3 flex items-baseline justify-between border-t border-[#F3EEE9] pt-2">
                  <span className="text-sm font-bold text-[#8C5647]">{formatRupiah(s.price, currency)}</span>
                  {s.estimated_duration ? <span className="text-[11px] text-[#75625C]">{s.estimated_duration} mnt</span> : null}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Panel Kanan: Keranjang & Ringkasan */}
      <div className="lg:col-span-5 xl:col-span-4">
        <div className="sticky top-20 rounded-xl border border-[#E6DDD6] bg-white flex flex-col max-h-[calc(100vh-6.5rem)]">
          <div className="flex items-center justify-between border-b border-[#E6DDD6] px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4 text-[#8C5647]" />
              <h2 className="text-sm font-bold text-[#2D1E1A]">Keranjang ({totalItemsInCart} item)</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCustomerModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DDD2C9] px-2.5 py-1 text-xs font-medium text-[#2D1E1A] hover:bg-[#FAF8F5] cursor-pointer"
              >
                <UserRound className="h-3.5 w-3.5 text-[#B58476]" />
                {customerName || petName ? "Pelanggan ✓" : "Pelanggan"}
              </button>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCart}
                  title="Kosongkan Keranjang (F8)"
                  className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Daftar Item Keranjang */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#F3EEE9] px-4">
            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#75625C]">
                Keranjang kosong. Klik produk/layanan atau scan barcode (F2).
              </div>
            ) : (
              cart.map((item) => (
                <div key={`${item.kind}:${item.id}`} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {item.kind === "service" && (
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">Jasa</span>
                      )}
                      <p className="truncate text-xs font-semibold text-[#2D1E1A]">{item.name}</p>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#75625C]">
                      {formatRupiah(item.unit_price, currency)} × {item.quantity} ={" "}
                      <strong className="text-[#2D1E1A]">{formatRupiah(item.unit_price * item.quantity, currency)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateQty(item.kind, item.id, item.quantity - 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-[#DDD2C9] hover:bg-[#FAF8F5] cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => updateQty(item.kind, item.id, parseInt(e.target.value, 10) || 1)}
                      className="h-7 w-11 rounded-md border border-[#DDD2C9] text-center text-xs font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => updateQty(item.kind, item.id, item.quantity + 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-[#DDD2C9] hover:bg-[#FAF8F5] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Diskon, Pajak & Total */}
          <div className="border-t border-[#E6DDD6] bg-[#FAF8F5]/60 p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={discountType}
                onChange={(e) => {
                  setDiscountType(e.target.value as DiscountType);
                  setDiscountValue(0);
                }}
                className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
              >
                <option value="none">Tanpa Diskon</option>
                <option value="percentage">Diskon (%)</option>
                <option value="fixed">Diskon Nominal ({currency})</option>
              </select>
              {discountType !== "none" && (
                <input
                  type="number"
                  min={0}
                  max={discountType === "percentage" ? 100 : totals.subtotal}
                  value={discountValue || ""}
                  onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={discountType === "percentage" ? "0 - 100%" : "Nominal"}
                  className="h-9 rounded-lg border border-[#DDD2C9] bg-white px-2.5 text-xs"
                />
              )}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[#75625C]">
                <span>Subtotal</span>
                <span>{formatRupiah(totals.subtotal, currency)}</span>
              </div>
              {totals.discount_amount > 0 && (
                <div className="flex justify-between text-[#9A5B13]">
                  <span>Diskon</span>
                  <span>-{formatRupiah(totals.discount_amount, currency)}</span>
                </div>
              )}
              {settings?.tax_enabled && (
                <div className="flex justify-between text-[#75625C]">
                  <span>Pajak ({settings.tax_percentage}%)</span>
                  <span>{formatRupiah(totals.tax_amount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E6DDD6] pt-2 text-base font-bold text-[#2D1E1A]">
                <span>Grand Total</span>
                <span className="text-[#8C5647]">{formatRupiah(totals.grand_total, currency)}</span>
              </div>
            </div>

            <Button size="lg" className="w-full" disabled={cart.length === 0} onClick={openPaymentModal}>
              <CreditCard className="h-4 w-4" /> Bayar Sekarang (F4)
            </Button>
          </div>
        </div>
      </div>

      {/* Modal Scanner Kamera */}
      <CameraScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} onDetected={handleBarcodeMatch} />

      {/* Modal Pelanggan & Hewan */}
      <Modal open={customerModalOpen} onClose={() => setCustomerModalOpen(false)} title="Data Pelanggan & Hewan (Opsional)">
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#2D1E1A] mb-1">Nama Pelanggan</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Mis. Ibu Sari"
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#2D1E1A] mb-1">Nama Hewan</label>
              <input
                type="text"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="Mis. Mochi"
                className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#2D1E1A] mb-1">Jenis Hewan</label>
              <select
                value={petType}
                onChange={(e) => setPetType(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm bg-white"
              >
                <option value="">-- Pilih --</option>
                {PET_TYPES.map((pt) => (
                  <option key={pt} value={pt}>
                    {pt}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#2D1E1A] mb-1">Catatan Transaksi</label>
            <textarea
              rows={2}
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              className="w-full rounded-lg border border-[#DDD2C9] p-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setCustomerModalOpen(false)}>Simpan</Button>
          </div>
        </div>
      </Modal>

      {/* Modal Pembayaran */}
      <Modal open={payModalOpen} onClose={() => setPayModalOpen(false)} title="Pembayaran Kasir">
        <div className="space-y-4">
          <div className="rounded-xl bg-[#FAF8F5] p-4 text-center">
            <div className="text-xs text-[#75625C]">Total Tagihan</div>
            <div className="mt-1 text-2xl font-bold text-[#8C5647]">{formatRupiah(totals.grand_total, currency)}</div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#2D1E1A] mb-1.5">Metode Pembayaran</label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(m);
                    setPaymentAmount(totals.grand_total);
                  }}
                  className={`rounded-lg border py-2.5 text-xs font-semibold cursor-pointer ${
                    paymentMethod === m
                      ? "border-[#8C5647] bg-[#8C5647] text-white"
                      : "border-[#DDD2C9] bg-white text-[#2D1E1A] hover:bg-[#FAF8F5]"
                  }`}
                >
                  {PAYMENT_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          {paymentMethod === "cash" && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-[#2D1E1A] mb-1">Uang Diterima</label>
                <input
                  type="number"
                  min={0}
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="h-11 w-full rounded-lg border border-[#DDD2C9] px-3 text-base font-bold text-[#2D1E1A]"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setPaymentAmount(totals.grand_total)}>
                  Uang Pas
                </Button>
                {[20000, 50000, 100000, 200000].map((v) => (
                  <Button key={v} size="sm" variant="outline" onClick={() => setPaymentAmount(v)}>
                    {formatRupiah(v, currency)}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[10000, 50000, 100000].map((inc) => (
                  <Button key={inc} size="sm" variant="ghost" onClick={() => setPaymentAmount((p) => p + inc)}>
                    +{formatRupiah(inc, currency)}
                  </Button>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[#E6DDD6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm">
                <span className="text-[#75625C]">Kembalian</span>
                <span className={`font-bold ${paymentAmount < totals.grand_total ? "text-red-600" : "text-[#8C5647]"}`}>
                  {paymentAmount < totals.grand_total ? "Kurang" : formatRupiah(cashChange, currency)}
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#2D1E1A] mb-1">Catatan Pembayaran (Opsional)</label>
            <input
              type="text"
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
              placeholder="Mis. No. referensi transfer / QRIS"
              className="h-10 w-full rounded-lg border border-[#DDD2C9] px-3 text-sm"
            />
          </div>

          <Button
            size="lg"
            className="w-full"
            loading={submitting}
            disabled={paymentMethod === "cash" && paymentAmount < totals.grand_total}
            onClick={handleCheckout}
          >
            Konfirmasi Pembayaran
          </Button>
        </div>
      </Modal>

      {/* Modal Transaksi Berhasil & Struk */}
      <Modal
        open={!!receiptData}
        onClose={() => setReceiptData(null)}
        title="Transaksi Berhasil"
        subtitle={receiptData?.transaction.transaction_number}
        maxWidth="max-w-xl"
      >
        {receiptData && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700" />
              <div className="text-xs">
                <div className="font-bold text-emerald-900">
                  Total: {formatRupiah(receiptData.transaction.grand_total, currency)} ({PAYMENT_LABEL[receiptData.transaction.payment_method]})
                </div>
                {receiptData.transaction.payment_method === "cash" && (
                  <div className="text-emerald-800">
                    Kembalian: <strong>{formatRupiah(receiptData.transaction.change_amount, currency)}</strong>
                  </div>
                )}
              </div>
            </div>
            <ReceiptPreview transaction={receiptData.transaction} items={receiptData.items} settings={receiptData.settings} />
          </div>
        )}
      </Modal>
    </div>
  );
}
