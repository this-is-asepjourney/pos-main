"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  CheckCircle2,
  PanelRightClose,
  PanelRightOpen,
  PauseCircle,
  Play,
  Search,
  ShoppingCart,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { CartPanel } from "@/components/cart-panel";
import { ProductCard } from "@/components/product-card";
import { ReceiptModal } from "@/components/receipt-modal";
import { SuccessPopup } from "@/components/success-popup";
import { useAuth } from "@/components/app-provider";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { checkout } from "@/services/transaction-service";
import { getProducts, getCategories } from "@/services/product-service";
import { getCustomers } from "@/services/customer-service";
import type {
  CartItem,
  Category,
  Customer,
  HeldOrder,
  PaymentMethod,
  PosTransaction,
  Product,
} from "@/types/pos";
import { clsx } from "clsx";

export default function CashierPage() {
  const { user, displayName, tenantId, branchActive, memberships } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [successPopup, setSuccessPopup] = useState("");
  const [cartSidebarOpen, setCartSidebarOpen] = useState(true);

  // Bro-POS v2.5: Hold Orders & Thermal Receipt
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [showHeldDrawer, setShowHeldDrawer] = useState(false);
  const [receiptTransaction, setReceiptTransaction] = useState<PosTransaction | null>(null);

  // Pricing Engine State
  const [voucherCode, setVoucherCode] = useState("");
  const [pricingResult, setPricingResult] = useState<any>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeStoreName =
    memberships.find((m) => m.tenantId === tenantId)?.tenantName ?? "Bro-POS Store";

  const holdStorageKey = tenantId ? `bropos_held_orders_${tenantId}` : "";

  useEffect(() => {
    if (!holdStorageKey) return;
    try {
      const raw = window.localStorage.getItem(holdStorageKey);
      if (raw) setHeldOrders(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
  }, [holdStorageKey]);

  const persistHeldOrders = (next: HeldOrder[]) => {
    setHeldOrders(next);
    if (!holdStorageKey) return;
    try {
      window.localStorage.setItem(holdStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const fetchData = async () => {
    if (!tenantId) return;
    try {
      const [prods, cats, custs] = await Promise.all([
        getProducts(),
        getCategories(),
        getCustomers().catch(() => [] as Customer[]),
      ]);
      setProducts(prods);
      setCategories(cats);
      setCustomers(custs);
    } catch (error: any) {
      if (error?.message === "Failed to fetch" || error?.name === "AbortError") return;
      console.error("Gagal memuat data:", error);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 20000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        (product.sku ?? "").toLowerCase().includes(q) ||
        (product.barcode ?? "").toLowerCase().includes(q);
      const matchesCategory =
        activeCategory === "all" || product.categoryId === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [activeCategory, products, query]);

  // Call Pricing Engine automatically
  useEffect(() => {
    if (cart.length === 0) {
      setPricingResult(null);
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      try {
        const res = await fetch("/api/transactions/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cart, voucherCode }),
        });
        const data = await res.json();
        setPricingResult(data);
      } catch (err) {
        console.error("Pricing error:", err);
      }
    }, 350);

    return () => clearTimeout(delayDebounceFn);
  }, [cart, voucherCode]);

  const total = pricingResult?.total ?? cart.reduce((sum, item) => sum + item.subtotal, 0);
  const effectivePaidAmount = paymentMethod === "qris" ? total : paidAmount;
  const lowStockProducts = products.filter((product) => product.stock <= 10).length;

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      setNotice({ type: "error", message: `Stok ${product.name} habis.` });
      return;
    }
    setNotice(null);
    setCartSidebarOpen(true);
    setCart((currentCart) => {
      const existing = currentCart.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.qty >= product.stock) return currentCart;
        return currentCart.map((item) =>
          item.productId === product.id
            ? { ...item, qty: item.qty + 1, subtotal: (item.qty + 1) * item.price }
            : item,
        );
      }

      return [
        ...currentCart,
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          costPrice: product.costPrice,
          qty: 1,
          stock: product.stock,
          subtotal: product.price,
          categoryId: product.categoryId,
          categoryName: product.categoryName,
          imageUrl: product.imageUrl,
        },
      ];
    });
  };

  // Barcode scanner / Enter on exact SKU or Barcode
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && query.trim()) {
      const q = query.trim().toLowerCase();
      const exactMatch = products.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === q) ||
          (p.sku && p.sku.toLowerCase() === q),
      );
      if (exactMatch) {
        e.preventDefault();
        addToCart(exactMatch);
        setQuery("");
        setSuccessPopup(`Scan masuk: ${exactMatch.name}`);
      } else if (filteredProducts.length === 1) {
        e.preventDefault();
        addToCart(filteredProducts[0]);
        setQuery("");
      }
    } else if (e.key === "Escape") {
      setQuery("");
    }
  };

  const increaseQty = (productId: string) => {
    setCart((currentCart) =>
      currentCart.map((item) =>
        item.productId === productId && item.qty < item.stock
          ? { ...item, qty: item.qty + 1, subtotal: (item.qty + 1) * item.price }
          : item,
      ),
    );
  };

  const decreaseQty = (productId: string) => {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.productId === productId
            ? { ...item, qty: item.qty - 1, subtotal: (item.qty - 1) * item.price }
            : item,
        )
        .filter((item) => item.qty > 0),
    );
  };

  const updateItemNote = (productId: string, notes: string) => {
    setCart((currentCart) =>
      currentCart.map((item) =>
        item.productId === productId ? { ...item, notes } : item,
      ),
    );
  };

  const handleHoldOrder = () => {
    if (!cart.length) return;
    const customer = customers.find((c) => c.id === selectedCustomerId);
    const held: HeldOrder = {
      id: `hold-${Date.now()}`,
      label: customer?.name || `Antrean #${heldOrders.length + 1}`,
      cart,
      voucherCode: voucherCode || undefined,
      customerId: selectedCustomerId || undefined,
      customerName: customer?.name,
      savedAt: new Date().toISOString(),
    };
    persistHeldOrders([held, ...heldOrders]);
    setCart([]);
    setVoucherCode("");
    setSelectedCustomerId("");
    setPaidAmount(0);
    setPricingResult(null);
    setSuccessPopup(`Order ditunda (${held.label}).`);
  };

  const handleResumeHeldOrder = (order: HeldOrder) => {
    setCart(order.cart);
    setVoucherCode(order.voucherCode ?? "");
    setSelectedCustomerId(order.customerId ?? "");
    persistHeldOrders(heldOrders.filter((h) => h.id !== order.id));
    setShowHeldDrawer(false);
    setCartSidebarOpen(true);
    setNotice({ type: "success", message: `Melanjutkan order: ${order.label}` });
  };

  const handleDeleteHeldOrder = (id: string) => {
    persistHeldOrders(heldOrders.filter((h) => h.id !== id));
  };

  const handleCheckout = async () => {
    if (!tenantId) {
      setNotice({ type: "error", message: "Tenant aktif belum dipilih." });
      return;
    }
    if (!cart.length || isCheckingOut) return;
    setIsCheckingOut(true);
    setNotice(null);

    const idempotencyKey = `pos-${tenantId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
      const result = await checkout({
        cart,
        totalPrice: total,
        paidAmount: effectivePaidAmount,
        paymentMethod,
        userId: user?.uid ?? "operator",
        userName: displayName,
        branchId: branchActive,
        voucherCode: voucherCode || undefined,
        customerId: selectedCustomerId || undefined,
        idempotencyKey,
      });

      const successMessage = `Transaksi ${result.invoiceCode} berhasil disimpan.`;
      setNotice({ type: "success", message: successMessage });
      setSuccessPopup(successMessage);
      if (result.transaction) {
        setReceiptTransaction(result.transaction);
      }
      setCart([]);
      setVoucherCode("");
      setSelectedCustomerId("");
      setPricingResult(null);
      setPaidAmount(0);
      fetchData();
    } catch (error) {
      setNotice({
        type: "error",
        message: error instanceof Error ? error.message : "Checkout gagal diproses.",
      });
    } finally {
      setIsCheckingOut(false);
    }
  };

  // Global keyboard shortcuts (F2 Search, F8 Hold, F9 Checkout)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F8" && cart.length > 0) {
        e.preventDefault();
        handleHoldOrder();
      } else if (
        e.key === "F9" &&
        cart.length > 0 &&
        effectivePaidAmount >= total &&
        !isCheckingOut
      ) {
        e.preventDefault();
        handleCheckout();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, effectivePaidAmount, total, isCheckingOut, paymentMethod, voucherCode, selectedCustomerId]);

  return (
    <AppShell allowedRoles={["owner", "admin", "cashier"]}>
      <SuccessPopup message={successPopup} onClose={() => setSuccessPopup("")} />
      <ReceiptModal
        transaction={receiptTransaction}
        storeName={activeStoreName}
        onClose={() => setReceiptTransaction(null)}
      />

      {/* Held Orders Modal */}
      {showHeldDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                Antrean Order Ditunda ({heldOrders.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowHeldDrawer(false)}
                className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600"
              >
                Tutup
              </button>
            </div>
            <div className="max-h-96 space-y-3 overflow-y-auto">
              {heldOrders.map((h) => {
                const sub = h.cart.reduce((s, i) => s + i.subtotal, 0);
                return (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div>
                      <p className="font-black text-slate-900">{h.label}</p>
                      <p className="text-xs font-semibold text-slate-500">
                        {h.cart.length} item • {formatCurrency(sub)} • {formatDateTime(h.savedAt)}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleResumeHeldOrder(h)}
                        className="flex items-center gap-1 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-black text-white hover:bg-cyan-700"
                      >
                        <Play size={13} />
                        Lanjut
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHeldOrder(h.id)}
                        className="rounded-xl bg-rose-100 p-2 text-rose-600 hover:bg-rose-200"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {heldOrders.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">
                  Tidak ada order yang ditunda.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {!cartSidebarOpen ? (
        <button
          type="button"
          onClick={() => setCartSidebarOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white shadow-2xl shadow-slate-950/25 transition hover:bg-cyan-600"
        >
          <ShoppingCart size={18} />
          Keranjang {cart.length ? `(${cart.length})` : ""}
        </button>
      ) : null}

      <div
        className={clsx(
          "grid min-h-screen gap-5 p-4 xl:p-6",
          cartSidebarOpen ? "xl:grid-cols-[1fr_430px]" : "xl:grid-cols-1",
        )}
      >
        <section className="min-w-0 space-y-5">
          <header className="overflow-hidden rounded-[2rem] bg-slate-950 p-6 text-white shadow-2xl shadow-slate-950/15">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-cyan-200">
                  <Sparkles size={16} />
                  Bro-POS v2.5 • Shift aktif - {displayName}
                </p>
                <h1 className="mt-3 max-w-2xl text-4xl font-black tracking-tight lg:text-5xl">
                  Kasir cepat dengan stok real-time.
                </h1>
                <p className="mt-3 max-w-xl text-xs text-slate-400">
                  Shortcut: <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-cyan-300">F2</kbd> Cari/Scan •{" "}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-amber-300">F8</kbd> Hold Order •{" "}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-emerald-300">F9</kbd> Bayar
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-3xl bg-white/10 p-4">
                  <p className="text-xs text-slate-400">Produk</p>
                  <p className="mt-2 text-2xl font-black">{products.length}</p>
                </div>
                <div className="rounded-3xl bg-white/10 p-4">
                  <p className="text-xs text-slate-400">Stok rendah</p>
                  <p className="mt-2 text-2xl font-black">{lowStockProducts}</p>
                </div>
                <div className="rounded-3xl bg-cyan-400 p-4 text-slate-950">
                  <p className="text-xs font-bold">Total cart</p>
                  <p className="mt-2 text-lg font-black">{formatCurrency(total)}</p>
                </div>
                <div className="col-span-2 flex gap-2 sm:col-span-3">
                  <button
                    type="button"
                    onClick={() => setShowHeldDrawer(true)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-3 py-3 text-xs font-black text-amber-200 transition hover:bg-amber-400/20"
                  >
                    <PauseCircle size={16} />
                    Order Ditunda ({heldOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartSidebarOpen((current) => !current)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-3 py-3 text-xs font-black text-white transition hover:bg-white/15"
                  >
                    {cartSidebarOpen ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}
                    {cartSidebarOpen ? "Hide Cart" : "Buka Cart"}
                  </button>
                </div>
              </div>
            </div>
          </header>

          {notice ? (
            <div
              className={clsx(
                "flex items-center gap-3 rounded-3xl border p-4 text-sm font-semibold",
                notice.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rose-200 bg-rose-50 text-rose-700",
              )}
            >
              {notice.type === "success" ? <CheckCircle2 size={19} /> : <TriangleAlert size={19} />}
              {notice.message}
            </div>
          ) : null}

          <div className="rounded-[2rem] border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 lg:flex-row">
              <label className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Cari nama produk, SKU, atau scan Barcode (Enter)..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-12 font-semibold outline-none ring-cyan-200 transition focus:border-cyan-300 focus:ring-4"
                />
                <Barcode
                  size={19}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </label>
              <div className="flex gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setActiveCategory("all")}
                  className={clsx(
                    "min-w-max rounded-2xl px-4 py-3 text-sm font-bold transition",
                    activeCategory === "all"
                      ? "bg-slate-950 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                  )}
                >
                  Semua
                </button>
                {categories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setActiveCategory(category.id)}
                    className={clsx(
                      "min-w-max rounded-2xl px-4 py-3 text-sm font-bold transition",
                      activeCategory === category.id
                        ? "bg-slate-950 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                    )}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} onAdd={addToCart} />
            ))}
          </div>
        </section>

        {cartSidebarOpen ? (
          <>
            <div
              className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm transition-opacity xl:hidden"
              onClick={() => setCartSidebarOpen(false)}
            />
            <div
              className={clsx(
                "fixed inset-y-0 right-0 z-50 w-full max-w-md p-4 transition-transform xl:static xl:z-auto xl:w-auto xl:max-w-none xl:translate-x-0 xl:p-0",
                "xl:sticky xl:top-6 xl:h-[calc(100vh-3rem)]",
              )}
            >
              <CartPanel
                onClose={() => setCartSidebarOpen(false)}
                cart={cart}
                paidAmount={effectivePaidAmount}
                paymentMethod={paymentMethod}
                isCheckingOut={isCheckingOut}
                onPaidAmountChange={setPaidAmount}
                onPaymentMethodChange={(method) => {
                  setPaymentMethod(method);
                  setPaidAmount(0);
                }}
                onIncrease={increaseQty}
                onDecrease={decreaseQty}
                onRemove={(productId) =>
                  setCart((currentCart) => currentCart.filter((item) => item.productId !== productId))
                }
                onNoteChange={updateItemNote}
                onHoldOrder={handleHoldOrder}
                pricingResult={pricingResult}
                voucherCode={voucherCode}
                onVoucherCodeChange={setVoucherCode}
                customers={customers}
                selectedCustomerId={selectedCustomerId}
                onSelectCustomer={setSelectedCustomerId}
                onCheckout={handleCheckout}
              />
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
