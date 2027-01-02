import type { ShiftAttendance, TenantRole } from "@/types/pos";

export const getActiveShifts = async (): Promise<ShiftAttendance[]> => {
  const response = await fetch("/api/attendance?status=active");
  if (!response.ok) throw new Error("Gagal memuat shift aktif.");
  return response.json();
};

export const getAttendanceHistory = async (maxItems = 100): Promise<ShiftAttendance[]> => {
  const response = await fetch(`/api/attendance?limit=${maxItems}`);
  if (!response.ok) throw new Error("Gagal memuat riwayat absensi.");
  return response.json();
};

export const startShift = async (
  _userId?: string,
  _userName?: string,
  _role?: TenantRole,
  branchId: string = "main",
  openingCash: number = 0,
): Promise<string> => {
  const response = await fetch("/api/attendance/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, openingCash }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || "Gagal memulai shift.");
  }

  const data = await response.json();
  return data.id;
};

export type ShiftEndSummary = {
  openingCash: number;
  cashSales: number;
  qrisSales: number;
  debitSales: number;
  trxCount: number;
  expectedCash: number;
  closingCash: number;
  cashDifference: number;
};

export const endShift = async (
  shiftId: string,
  closingCash?: number,
  notes?: string,
): Promise<{ success: boolean; summary?: ShiftEndSummary }> => {
  const response = await fetch(`/api/attendance/${shiftId}/end`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ closingCash, notes }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || "Gagal mengakhiri shift.");
  }

  return response.json();
};
