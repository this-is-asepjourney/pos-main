"use client";

import { useState } from "react";
import { Printer, Share2, X, CheckCircle2 } from "lucide-react";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { PosTransaction } from "@/types/pos";

type ReceiptModalProps = {
  transaction: PosTransaction | null;
  storeName?: string;
  onClose: () => void;
};

export function ReceiptModal({
  transaction,
  storeName = "Bro-POS Store",
  onClose,
}: ReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<"58mm" | "80mm">("58mm");
  const [waPhone, setWaPhone] = useState("");

  if (!transaction) return null;

  const subtotal =
    transaction.subtotal ??
    transaction.items.reduce((sum, item) => sum + item.subtotal, 0);

  const handlePrint = () => {
    window.print();
  };

  const buildWhatsappText = () => {
    const lines = [
      `*${storeName}*`,
      `No: ${transaction.invoiceCode}`,
      `Waktu: ${formatDateTime(transaction.createdAt)}`,
      `Kasir: ${transaction.userName}`,
      ...(transaction.customerName ? [`Pelanggan: ${transaction.customerName}`] : []),
      "------------------------------",
      ...transaction.items.map(
        (item) =>
          `${item.name} x${item.qty} = ${formatCurrency(item.subtotal)}${item.notes ? ` (${item.notes})` : ""}`,
      ),
      "------------------------------",
      `Subtotal: ${formatCurrency(subtotal)}`,
      ...(transaction.discountAmount && transaction.discountAmount > 0
        ? [`Diskon: -${formatCurrency(transaction.discountAmount)}`]
        : []),
      ...(transaction.taxAmount && transaction.taxAmount > 0
        ? [`Pajak: +${formatCurrency(transaction.taxAmount)}`]
        : []),
      `*TOTAL: ${formatCurrency(transaction.totalPrice)}*`,
      `Bayar (${transaction.paymentMethod.toUpperCase()}): ${formatCurrency(transaction.paidAmount)}`,
      `Kembali: ${formatCurrency(transaction.changeAmount)}`,
      "",
      "Terima kasih telah berbelanja!",
    ];
    return lines.join("\n");
  };

  const handleShareWhatsapp = () => {
    const text = encodeURIComponent(buildWhatsappText());
    const cleanPhone = waPhone.replace(/[^\d]/g, "");
    const normalizedPhone = cleanPhone.startsWith("0")
      ? `62${cleanPhone.slice(1)}`
      : cleanPhone;
    const url = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Header (hidden saat print) */}
        <div className="no-print flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={20} className="text-emerald-600" />
            <h3 className="font-black text-slate-900">Struk Transaksi</h3>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-slate-200/70 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPaperWidth("58mm")}
                className={`rounded-lg px-2.5 py-1 transition ${
                  paperWidth === "58mm"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setPaperWidth("80mm")}
                className={`rounded-lg px-2.5 py-1 transition ${
                  paperWidth === "80mm"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                80mm
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              aria-label="Tutup struk"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Area Thermal Receipt (dicetak saat window.print) */}
        <div className="flex-1 overflow-y-auto bg-slate-100/70 p-5">
          <div
            id="thermal-receipt-print"
            className="mx-auto rounded-2xl bg-white p-5 font-mono text-xs text-slate-900 shadow-sm ring-1 ring-slate-200"
            style={{ width: paperWidth === "58mm" ? "240px" : "320px" }}
          >
            <div className="text-center">
              <p className="text-sm font-black uppercase tracking-wide">{storeName}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">Bro-POS v2.5 Thermal Receipt</p>
              {transaction.status !== "completed" && (
                <p className="mt-1 inline-block rounded bg-rose-100 px-2 py-0.5 text-[10px] font-black uppercase text-rose-700">
                  {transaction.status}
                </p>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span>Invoice</span>
                <span className="font-bold">{transaction.invoiceCode}</span>
              </div>
              <div className="flex justify-between">
                <span>Tanggal</span>
                <span>{formatDateTime(transaction.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kasir</span>
                <span>{transaction.userName}</span>
              </div>
              {transaction.customerName && (
                <div className="flex justify-between">
                  <span>Member</span>
                  <span className="font-bold">{transaction.customerName}</span>
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-2">
              {transaction.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`}>
                  <div className="flex justify-between gap-2 font-bold">
                    <span className="truncate">{item.name}</span>
                    <span className="shrink-0">{formatCurrency(item.subtotal)}</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {item.qty} x {formatCurrency(item.price)}
                    {item.notes ? ` • ${item.notes}` : ""}
                  </div>
                </div>
              ))}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {(transaction.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon</span>
                  <span>-{formatCurrency(transaction.discountAmount ?? 0)}</span>
                </div>
              )}
              {(transaction.taxAmount ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>Pajak</span>
                  <span>+{formatCurrency(transaction.taxAmount ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-dashed border-slate-300 pt-1.5 text-sm font-black">
                <span>TOTAL</span>
                <span>{formatCurrency(transaction.totalPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span>Bayar ({transaction.paymentMethod.toUpperCase()})</span>
                <span>{formatCurrency(transaction.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Kembalian</span>
                <span>{formatCurrency(transaction.changeAmount)}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />
            <p className="text-center text-[10px] text-slate-500">
              Terima kasih telah berbelanja di {storeName}!
            </p>
          </div>
        </div>

        {/* Footer Actions (hidden saat print) */}
        <div className="no-print space-y-3 border-t border-slate-100 bg-white p-4">
          <div className="flex gap-2">
            <input
              type="tel"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="No. WA pelanggan (opsional, mis. 0812...)"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={handleShareWhatsapp}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-black text-white transition hover:bg-emerald-700"
            >
              <Share2 size={15} />
              WhatsApp
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 py-3 text-sm font-black text-white transition hover:bg-slate-800"
            >
              <Printer size={17} />
              Cetak Struk ({paperWidth})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-200"
            >
              Selesai
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
