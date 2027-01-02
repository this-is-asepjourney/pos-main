"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ReceiptModal } from "@/components/receipt-modal";
import { SuccessPopup } from "@/components/success-popup";
import { useAuth } from "@/components/app-provider";
import { formatCurrency, formatDateTime } from "@/lib/format";
import {
  getTransactions,
  voidOrRefundTransaction,
} from "@/services/transaction-service";
import type { PosTransaction } from "@/types/pos";
import {
  AlertTriangle,
  Download,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { clsx } from "clsx";

export default function TransactionsPage() {
  const { tenantId, memberships } = useAuth();
  const [transactions, setTransactions] = useState<PosTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportError, setExportError] = useState("");
  const [successPopup, setSuccessPopup] = useState("");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals
  const [receiptTrx, setReceiptTrx] = useState<PosTransaction | null>(null);
  const [voidTarget, setVoidTarget] = useState<PosTransaction | null>(null);
  const [voidType, setVoidType] = useState<"voided" | "refunded">("voided");
  const [voidReason, setVoidReason] = useState("");
  const [submittingVoid, setSubmittingVoid] = useState(false);

  const storeName =
    memberships.find((m) => m.tenantId === tenantId)?.tenantName ?? "Bro-POS Store";

  const fetchTransactions = async () => {
    try {
      const data = await getTransactions({
        limit: 100,
        q: searchQuery || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        paymentMethod: paymentFilter,
        status: statusFilter,
      });
      setTransactions(data);
    } catch (error: any) {
      if (error?.message === "Failed to fetch" || error?.name === "AbortError") return;
      console.error("Gagal memuat transaksi:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTransactions();
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, fromDate, toDate, paymentFilter, statusFilter]);

  const handleExport = async () => {
    setExportError("");
    try {
      const res = await fetch("/api/transactions/export");
      if (!res.ok) {
        const errorData = await res.json();
        setExportError(errorData.error || "Gagal mengunduh Excel.");
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Transaksi_${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      setExportError("Gagal terhubung ke server.");
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget || !voidReason.trim()) return;
    setSubmittingVoid(true);
    try {
      await voidOrRefundTransaction(voidTarget.id, voidType, voidReason.trim());
      setSuccessPopup(
        `Transaksi ${voidTarget.invoiceCode} berhasil di-${voidType === "voided" ? "void" : "refund"} & stok dikembalikan.`,
      );
      setVoidTarget(null);
      setVoidReason("");
      fetchTransactions();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal memproses void/refund.");
    } finally {
      setSubmittingVoid(false);
    }
  };

  const totalCompleted = transactions
    .filter((t) => t.status === "completed")
    .reduce((sum, t) => sum + t.totalPrice, 0);

  return (
    <AppShell allowedRoles={["owner", "admin"]}>
      <SuccessPopup message={successPopup} onClose={() => setSuccessPopup("")} />
      <ReceiptModal
        transaction={receiptTrx}
        storeName={storeName}
        onClose={() => setReceiptTrx(null)}
      />

      {/* Void / Refund Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">
                Void / Refund Transaksi
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mb-4 rounded-2xl bg-rose-50 p-4 text-xs font-semibold text-rose-800">
              <p className="font-black">{voidTarget.invoiceCode}</p>
              <p className="mt-1">
                Total {formatCurrency(voidTarget.totalPrice)} ({voidTarget.items.length} item).
                Stok semua produk pada transaksi ini akan dikembalikan otomatis ke inventori.
              </p>
            </div>
            <form onSubmit={handleConfirmVoid} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVoidType("voided")}
                  className={clsx(
                    "rounded-xl py-2.5 text-xs font-black uppercase transition",
                    voidType === "voided"
                      ? "bg-rose-600 text-white"
                      : "bg-slate-100 text-slate-600",
                  )}
                >
                  Void (Batal)
                </button>
                <button
                  type="button"
                  onClick={() => setVoidType("refunded")}
                  className={clsx(
                    "rounded-xl py-2.5 text-xs font-black uppercase transition",
                    voidType === "refunded"
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 text-slate-600",
                  )}
                >
                  Refund (Kembali Dana)
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Alasan (Wajib untuk Audit Log)
                </label>
                <textarea
                  required
                  rows={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Contoh: Salah input item, pelanggan batal beli..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-rose-400"
                />
              </div>
              <button
                type="submit"
                disabled={submittingVoid}
                className="w-full rounded-xl bg-rose-600 py-3 text-sm font-black text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {submittingVoid ? "Memproses..." : "Konfirmasi & Pulihkan Stok"}
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="p-4 lg:p-8">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-slate-950">
              Riwayat Transaksi
            </h1>
            <p className="mt-1 text-slate-500">
              {transactions.length} transaksi ditampilkan • Total selesai:{" "}
              <span className="font-black text-slate-900">{formatCurrency(totalCompleted)}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleExport}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Download size={16} /> Export Excel
            </button>
            <button
              onClick={fetchTransactions}
              className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-200"
            >
              Refresh
            </button>
          </div>
        </header>

        {/* Filter Bar v2.5 */}
        <div className="mb-6 grid gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari invoice, kasir, atau member..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm font-semibold outline-none focus:border-cyan-400"
            />
          </div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold outline-none"
            title="Dari tanggal"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold outline-none"
            title="Sampai tanggal"
          />
          <div className="flex gap-2">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-bold outline-none"
            >
              <option value="all">Semua Bayar</option>
              <option value="cash">Cash</option>
              <option value="qris">QRIS</option>
              <option value="debit">Debit</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-bold outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="completed">Selesai</option>
              <option value="voided">Void</option>
              <option value="refunded">Refund</option>
            </select>
          </div>
        </div>

        {exportError && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="text-amber-500" size={20} />
            <div>
              <p className="font-bold text-amber-800">Akses Ditolak</p>
              <p className="text-sm text-amber-700">{exportError}</p>
            </div>
            <a
              href="/subscription"
              className="ml-auto flex-shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black uppercase text-white transition hover:bg-amber-600"
            >
              Upgrade Plan
            </a>
          </div>
        )}

        <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="whitespace-nowrap px-5 py-4 font-bold">Invoice</th>
                  <th className="whitespace-nowrap px-5 py-4 font-bold">Waktu</th>
                  <th className="whitespace-nowrap px-5 py-4 font-bold">Kasir / Member</th>
                  <th className="whitespace-nowrap px-5 py-4 font-bold">Metode</th>
                  <th className="whitespace-nowrap px-5 py-4 font-bold">Status</th>
                  <th className="whitespace-nowrap px-5 py-4 text-right font-bold">Total</th>
                  <th className="whitespace-nowrap px-5 py-4 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      Memuat data...
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      Tidak ada transaksi sesuai filter.
                    </td>
                  </tr>
                ) : (
                  transactions.map((trx) => (
                    <tr key={trx.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-black text-slate-900">{trx.invoiceCode}</p>
                        <p className="text-xs text-slate-400">{trx.items.length} item</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs font-semibold text-slate-600">
                        {formatDateTime(trx.createdAt)}
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-800">{trx.userName}</p>
                        {trx.customerName && (
                          <p className="text-xs font-semibold text-cyan-700">
                            Member: {trx.customerName}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-black uppercase text-slate-700">
                          {trx.paymentMethod}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={clsx(
                            "rounded-full px-2.5 py-1 text-xs font-black uppercase",
                            trx.status === "completed"
                              ? "bg-emerald-100 text-emerald-700"
                              : trx.status === "voided"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-700",
                          )}
                        >
                          {trx.status}
                        </span>
                        {trx.voidReason && (
                          <p className="mt-1 max-w-[180px] truncate text-[11px] text-rose-600" title={trx.voidReason}>
                            {trx.voidReason}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-black text-slate-950">
                        {formatCurrency(trx.totalPrice)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReceiptTrx(trx)}
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700"
                            title="Cetak / Share Struk"
                          >
                            <Printer size={13} />
                            Struk
                          </button>
                          {trx.status === "completed" && (
                            <button
                              type="button"
                              onClick={() => {
                                setVoidTarget(trx);
                                setVoidType("voided");
                                setVoidReason("");
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-100"
                              title="Void / Refund Transaksi"
                            >
                              <RotateCcw size={13} />
                              Void
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
