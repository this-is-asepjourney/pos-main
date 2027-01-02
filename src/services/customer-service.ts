import type { Customer, StockMovement } from "@/types/pos";

export const getCustomers = async (q?: string): Promise<Customer[]> => {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  const res = await fetch(`/api/customers?${params.toString()}`);
  if (!res.ok) throw new Error("Gagal memuat pelanggan.");
  return res.json();
};

export const createCustomer = async (payload: {
  name: string;
  phone?: string;
  email?: string;
  notes?: string;
}): Promise<{ id: string; name: string }> => {
  const res = await fetch("/api/customers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Gagal menambah pelanggan.");
  }
  return res.json();
};

export const updateCustomer = async (
  id: string,
  payload: { name: string; phone?: string; email?: string; notes?: string },
) => {
  const res = await fetch(`/api/customers/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Gagal memperbarui pelanggan.");
  }
  return res.json();
};

export const deleteCustomer = async (id: string) => {
  const res = await fetch(`/api/customers/${id}`, { method: "DELETE" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Gagal menghapus pelanggan.");
  }
  return res.json();
};

export const getStockMovements = async (params?: {
  productId?: string;
  type?: string;
  limit?: number;
}): Promise<StockMovement[]> => {
  const sp = new URLSearchParams();
  if (params?.productId) sp.set("productId", params.productId);
  if (params?.type && params.type !== "all") sp.set("type", params.type);
  if (params?.limit) sp.set("limit", String(params.limit));
  const res = await fetch(`/api/stock-movements?${sp.toString()}`);
  if (!res.ok) throw new Error("Gagal memuat kartu stok.");
  return res.json();
};
