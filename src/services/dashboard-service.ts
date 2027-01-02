import type { DashboardStats } from "@/types/pos";

export const getDashboardStats = async (
  days: number = 7,
  branchId?: string,
): Promise<DashboardStats> => {
  const params = new URLSearchParams();
  params.set("days", String(days));
  if (branchId && branchId !== "*") {
    params.set("branchId", branchId);
  }
  const response = await fetch(`/api/dashboard?${params.toString()}`);
  if (!response.ok) throw new Error("Gagal memuat dashboard stats.");
  return response.json();
};
