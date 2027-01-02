import type {
  CheckoutPayload,
  PosTransaction,
  TransactionUpdateInput,
} from "@/types/pos";

export type TransactionFilterParams = {
  limit?: number;
  offset?: number;
  branchId?: string;
  cashierId?: string;
  q?: string;
  from?: string;
  to?: string;
  paymentMethod?: string;
  status?: string;
};

export const getTransactions = async (
  maxItemsOrFilter: number | TransactionFilterParams = 100,
  branchId?: string,
  cashierId?: string,
): Promise<PosTransaction[]> => {
  const params = new URLSearchParams();

  if (typeof maxItemsOrFilter === "number") {
    if (maxItemsOrFilter) params.append("limit", maxItemsOrFilter.toString());
    if (branchId && branchId !== "*") params.append("branchId", branchId);
    if (cashierId) params.append("cashierId", cashierId);
  } else {
    const f = maxItemsOrFilter;
    if (f.limit) params.append("limit", f.limit.toString());
    if (f.offset) params.append("offset", f.offset.toString());
    if (f.branchId && f.branchId !== "*") params.append("branchId", f.branchId);
    if (f.cashierId) params.append("cashierId", f.cashierId);
    if (f.q) params.append("q", f.q);
    if (f.from) params.append("from", f.from);
    if (f.to) params.append("to", f.to);
    if (f.paymentMethod && f.paymentMethod !== "all") params.append("paymentMethod", f.paymentMethod);
    if (f.status && f.status !== "all") params.append("status", f.status);
  }

  const response = await fetch(`/api/transactions?${params.toString()}`);
  if (!response.ok) throw new Error("Gagal memuat transaksi.");
  return response.json();
};

export const checkout = async (
  payload: CheckoutPayload,
): Promise<{ invoiceCode: string; transaction?: PosTransaction }> => {
  const response = await fetch("/api/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || "Checkout gagal diproses.");
  }

  return response.json();
};

export const updateTransaction = async (
  transactionId: string,
  payload: TransactionUpdateInput,
) => {
  const response = await fetch(`/api/transactions/${transactionId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || "Gagal mengubah transaksi.");
  }

  return response.json();
};

export const voidOrRefundTransaction = async (
  transactionId: string,
  status: "voided" | "refunded",
  reason: string,
) => {
  const response = await fetch(`/api/transactions/${transactionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, reason }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || "Gagal memproses void/refund.");
  }

  return response.json();
};
