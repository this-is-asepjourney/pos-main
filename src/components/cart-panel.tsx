"use client";

import { useState } from "react";
import { Minus, PauseCircle, Plus, Receipt, StickyNote, Trash2, UserCheck, X } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { createQrisImageUrl, isQrisConfigured } from "@/lib/qris";
import type { CartItem, Customer, PaymentMethod } from "@/types/pos";
import { clsx } from "clsx";
import { ProductImage } from "@/components/product-image";

type CartPanelProps = {
  cart: CartItem[];
  paidAmount: number;
  paymentMethod: PaymentMethod;
  isCheckingOut: boolean;
  onPaidAmountChange: (value: number) => void;
  onPaymentMethodChange: (value: PaymentMethod) => void;
  onIncrease: (productId: string) => void;
  onDecrease: (productId: string) => void;
  onRemove: (productId: string) => void;
  onNoteChange?: (productId: string, note: string) => void;
  onHoldOrder?: () => void;
  onCheckout: () => void;
  pricingResult?: any;
  voucherCode?: string;
  onVoucherCodeChange?: (code: string) => void;
  customers?: Customer[];
  selectedCustomerId?: string;
  onSelectCustomer?: (customerId: string) => void;
  onClose?: () => void;
};

const paymentMethods: Array<{ value: PaymentMethod; label: string }> = [
  { value: "cash", label: "Cash" },
  { value: "qris", label: "QRIS" },
  { value: "debit", label: "Debit" },
];

export function CartPanel({
  cart,
  paidAmount,
  paymentMethod,
  isCheckingOut,
  onPaidAmountChange,
  onPaymentMethodChange,
  onIncrease,
  onDecrease,
  onRemove,
  onNoteChange,
  onHoldOrder,
  onCheckout,
  pricingResult,
  voucherCode = "",
  onVoucherCodeChange,
  customers = [],
  selectedCustomerId = "",
  onSelectCustomer,
  onClose,
}: CartPanelProps) {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const total = pricingResult?.total ?? cart.reduce((sum, item) => sum + item.subtotal, 0);
  const change = Math.max(0, paidAmount - total);
  const qrisImageUrl = paymentMethod === "qris" ? createQrisImageUrl(total) : "";
  const canCheckout =
    cart.length > 0 &&
    paidAmount >= total &&
    !isCheckingOut &&
    (paymentMethod !== "qris" || isQrisConfigured) &&
    !pricingResult?.errors;

  const quickCashOptions = [
    { label: "Uang Pas", amount: total },
    { label: "+10rb", amount: (paidAmount || 0) + 10000 },
    { label: "+20rb", amount: (paidAmount || 0) + 20000 },
    { label: "+50rb", amount: (paidAmount || 0) + 50000 },
    { label: "+100rb", amount: (paidAmount || 0) + 100000 },
  ];

  return (
    <section className="flex h-full flex-col rounded-[2.5rem] bg-slate-950 p-6 text-white shadow-2xl ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">Keranjang</p>
          <h2 className="text-2xl font-black tracking-tight">Order Aktif</h2>
        </div>
        <div className="flex gap-2">
          {onHoldOrder && cart.length > 0 && (
            <button
              type="button"
              onClick={onHoldOrder}
              title="Tunda Order (F8)"
              className="flex h-12 items-center gap-1.5 rounded-2xl bg-amber-400/15 px-3 text-xs font-black text-amber-300 ring-1 ring-amber-400/30 transition hover:bg-amber-400/25"
            >
              <PauseCircle size={17} />
              Hold
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="flex size-12 items-center justify-center rounded-2xl bg-white/10 text-white transition hover:bg-white/20 xl:hidden"
              aria-label="Tutup Keranjang"
            >
              <X size={23} />
            </button>
          )}
          <span className="flex size-12 items-center justify-center rounded-2xl bg-cyan-400 text-slate-950">
            <Receipt size={23} />
          </span>
        </div>
      </div>

      {/* Member / Customer Picker */}
      {onSelectCustomer && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-white/5 px-3 py-2 ring-1 ring-white/10">
          <UserCheck size={16} className="shrink-0 text-cyan-400" />
          <select
            value={selectedCustomerId}
            onChange={(e) => onSelectCustomer(e.target.value)}
            className="w-full bg-transparent text-xs font-bold text-white outline-none"
          >
            <option value="" className="bg-slate-900 text-slate-300">
              Pelanggan Umum (Tanpa Member)
            </option>
            {customers.map((c) => (
              <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                {c.name} {c.phone ? `(${c.phone})` : ""} — {c.points} poin
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="no-scrollbar mt-5 flex-1 space-y-3 overflow-y-auto pr-1">
        {cart.length ? (
          cart.map((item) => (
            <div
              key={item.productId}
              className="group relative rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/5 transition-all hover:bg-white/10 hover:ring-white/10"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ProductImage
                    src={item.imageUrl}
                    name={item.name}
                    className="size-12 rounded-xl object-cover shadow-sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{item.name}</p>
                    <p className="text-xs text-slate-400">{formatCurrency(item.price)}</p>
                    {item.notes && editingNoteId !== item.productId && (
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-amber-300">
                        Catatan: {item.notes}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {onNoteChange && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingNoteId(editingNoteId === item.productId ? null : item.productId)
                      }
                      className={clsx(
                        "rounded-full p-1.5 transition-all",
                        item.notes
                          ? "bg-amber-400/20 text-amber-300"
                          : "text-slate-400 opacity-60 hover:bg-white/10 hover:text-white hover:opacity-100",
                      )}
                      title="Tambah catatan item"
                    >
                      <StickyNote size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemove(item.productId)}
                    className="rounded-full p-1.5 text-slate-400 opacity-60 transition-all hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                    aria-label={`Hapus ${item.name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {onNoteChange && editingNoteId === item.productId && (
                <input
                  type="text"
                  value={item.notes ?? ""}
                  onChange={(e) => onNoteChange(item.productId, e.target.value)}
                  placeholder="Catatan item (mis. Tanpa es, pedas)..."
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setEditingNoteId(null);
                  }}
                  className="mt-2 w-full rounded-xl bg-slate-900 px-3 py-1.5 text-xs text-white outline-none ring-1 ring-amber-400/40"
                />
              )}

              <div className="mt-3 flex items-center justify-between">
                <div className="flex items-center gap-2 rounded-2xl bg-slate-900 p-1">
                  <button
                    type="button"
                    onClick={() => onDecrease(item.productId)}
                    className="flex size-7 items-center justify-center rounded-xl bg-white/10"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-7 text-center text-sm font-bold">{item.qty}</span>
                  <button
                    type="button"
                    onClick={() => onIncrease(item.productId)}
                    disabled={item.qty >= item.stock}
                    className="flex size-7 items-center justify-center rounded-xl bg-white/10 disabled:opacity-40"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <p className="text-sm font-black">{formatCurrency(item.subtotal)}</p>
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-3xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
            Pilih produk atau scan barcode untuk mulai transaksi.
          </div>
        )}
      </div>

      <div className="mt-3 px-0.5">
        <label className="block">
          <span className="text-xs font-semibold text-slate-400">Voucher Promo (Opsional)</span>
          <input
            type="text"
            value={voucherCode}
            onChange={(e) => onVoucherCodeChange?.(e.target.value.toUpperCase())}
            placeholder="Ketik kode promo..."
            className="mt-1 w-full rounded-xl bg-white/5 px-3.5 py-2.5 text-sm font-bold uppercase tracking-wider text-white outline-none ring-1 ring-white/10 transition-all placeholder:normal-case placeholder:text-slate-500 focus:bg-white/10 focus:ring-2 focus:ring-cyan-400/50"
          />
        </label>
        {pricingResult?.errors && (
          <p className="mt-1 text-xs text-rose-400">{pricingResult.errors.join(", ")}</p>
        )}
      </div>

      <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
        <div className="grid grid-cols-3 gap-2">
          {paymentMethods.map((method) => (
            <button
              key={method.value}
              type="button"
              onClick={() => onPaymentMethodChange(method.value)}
              className={clsx(
                "rounded-xl px-3 py-2 text-sm font-bold transition-all duration-200",
                paymentMethod === method.value
                  ? "bg-cyan-500 text-slate-950 shadow-[0_0_12px_rgba(6,182,212,0.4)] ring-1 ring-cyan-400"
                  : "bg-white/5 text-slate-400 ring-1 ring-white/10 hover:bg-white/10 hover:text-white",
              )}
            >
              {method.label}
            </button>
          ))}
        </div>

        {paymentMethod === "qris" ? (
          <div className="rounded-3xl border border-cyan-300/30 bg-cyan-300/10 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-black text-cyan-100">QRIS Otomatis</p>
                <p className="mt-0.5 text-[11px] text-cyan-100/75">
                  Nominal QR mengikuti total belanja. Klik checkout setelah pembayaran diterima.
                </p>
              </div>
              <span className="rounded-full bg-cyan-300 px-3 py-1 text-xs font-black text-slate-950">
                {formatCurrency(total)}
              </span>
            </div>
            {isQrisConfigured && qrisImageUrl ? (
              <div className="mt-3 rounded-2xl bg-white p-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrisImageUrl} alt="QRIS pembayaran" className="mx-auto size-44 rounded-xl" />
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-dashed border-cyan-200/30 p-3 text-xs font-semibold text-cyan-100">
                Isi `NEXT_PUBLIC_QRIS_STATIC_PAYLOAD` di `.env` agar QRIS otomatis aktif.
              </div>
            )}
          </div>
        ) : (
          <div>
            <label className="block">
              <span className="text-xs font-semibold text-slate-300">Nominal bayar</span>
              <input
                type="number"
                min={0}
                value={paidAmount || ""}
                onChange={(event) => onPaidAmountChange(Number(event.target.value))}
                placeholder="0"
                className="mt-1.5 w-full rounded-xl bg-white/5 px-4 py-2.5 text-xl font-black text-white outline-none ring-1 ring-white/10 transition-all placeholder:text-slate-600 focus:bg-white/10 focus:ring-2 focus:ring-cyan-400/50"
              />
            </label>
            {cart.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {quickCashOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onPaidAmountChange(opt.amount)}
                    className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500 hover:text-slate-950"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5 rounded-2xl bg-white p-4 text-slate-950 shadow-inner">
          <div className="flex justify-between text-xs font-medium text-slate-500">
            <span>Subtotal ({cart.reduce((sum, item) => sum + item.qty, 0)} item)</span>
            <span className="font-bold text-slate-700">
              {formatCurrency(pricingResult?.subtotal ?? cart.reduce((sum, item) => sum + item.subtotal, 0))}
            </span>
          </div>
          {pricingResult?.discountAmount > 0 && (
            <div className="flex justify-between text-xs font-bold text-emerald-600">
              <span>Diskon Promo</span>
              <span>-{formatCurrency(pricingResult.discountAmount)}</span>
            </div>
          )}
          {pricingResult?.taxAmount > 0 && (
            <div className="flex justify-between text-xs font-semibold text-rose-500">
              <span>Pajak Transaksi</span>
              <span>+{formatCurrency(pricingResult.taxAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-100 pt-2 text-sm font-black text-slate-900">
            <span>Total</span>
            <span className="text-lg tracking-tight text-indigo-600">{formatCurrency(total)}</span>
          </div>
          <div className="flex items-end justify-between border-t border-slate-100 pt-2">
            <span className="text-xs font-bold text-slate-500">Kembalian</span>
            <span className="text-xl font-black tracking-tight text-emerald-500">{formatCurrency(change)}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={!canCheckout}
          onClick={onCheckout}
          className="group relative w-full overflow-hidden rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3.5 text-base font-black text-white shadow-[0_0_20px_rgba(6,182,212,0.3)] transition-all duration-300 hover:scale-[1.01] hover:shadow-[0_0_30px_rgba(6,182,212,0.5)] active:scale-[0.98] disabled:pointer-events-none disabled:bg-slate-800 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none"
        >
          <div className="absolute inset-0 translate-y-full bg-white/20 transition-transform duration-300 group-hover:translate-y-0" />
          <span className="relative">
            {isCheckingOut ? "Memproses Transaksi..." : "Selesaikan Pembayaran (F9)"}
          </span>
        </button>
      </div>
    </section>
  );
}
