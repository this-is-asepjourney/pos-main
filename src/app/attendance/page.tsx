"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Clock3,
  History,
  LogOut,
  PlayCircle,
  UsersRound,
  X,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/app-provider";
import { formatCurrency, formatDateTime, toDate } from "@/lib/format";
import {
  endShift,
  getActiveShifts,
  getAttendanceHistory,
  startShift,
  type ShiftEndSummary,
} from "@/services/attendance-service";
import type { ShiftAttendance } from "@/types/pos";

const formatShiftDuration = (shift: ShiftAttendance) => {
  const startedAt = toDate(shift.startedAt);
  const endedAt = shift.endedAt ? toDate(shift.endedAt) : new Date();
  const durationMs = Math.max(0, endedAt.getTime() - startedAt.getTime());
  const totalMinutes = Math.floor(durationMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (!hours) return `${minutes} menit`;
  return `${hours} jam ${minutes} menit`;
};

export default function AttendancePage() {
  const { user, displayName, role, tenantId, branchActive } = useAuth();
  const isManager = role === "admin" || role === "owner";
  const [myShift, setMyShift] = useState<ShiftAttendance | null>(null);
  const [activeShifts, setActiveShifts] = useState<ShiftAttendance[]>([]);
  const [attendanceHistory, setAttendanceHistory] = useState<ShiftAttendance[]>([]);
  const [message, setMessage] = useState("");
  const [processing, setProcessing] = useState(false);

  // Shift Cash Drawer v2.5
  const [openingCash, setOpeningCash] = useState<number>(0);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closingCash, setClosingCash] = useState<string>("");
  const [closeNotes, setCloseNotes] = useState("");
  const [lastSummary, setLastSummary] = useState<ShiftEndSummary | null>(null);

  const fetchData = async () => {
    if (!tenantId || !user?.uid) return;
    try {
      const shifts = await getActiveShifts();
      setActiveShifts(shifts);
      const mine = shifts.find((s) => s.userId === user.uid) ?? null;
      setMyShift(mine);

      if (isManager) {
        const history = await getAttendanceHistory(150);
        setAttendanceHistory(history);
      }
    } catch (error) {
      console.error("Gagal memuat data absensi:", error);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 20000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, user?.uid, isManager]);

  const displayedActiveShifts = isManager ? activeShifts : myShift ? [myShift] : [];

  const handleStartShift = async () => {
    if (!tenantId || !user?.uid) return;

    setProcessing(true);
    setMessage("");
    setLastSummary(null);

    try {
      await startShift(user.uid, displayName, role, branchActive, openingCash);
      setMessage(`Shift dimulai dengan modal kas awal ${formatCurrency(openingCash)}.`);
      setOpeningCash(0);
      fetchData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal memulai shift.");
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirmEndShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId || !myShift) return;

    setProcessing(true);
    setMessage("");

    try {
      const numericClosing = closingCash.trim() === "" ? undefined : Number(closingCash);
      const res = await endShift(myShift.id, numericClosing, closeNotes);
      if (res.summary) {
        setLastSummary(res.summary);
      }
      setMessage("Shift berhasil ditutup & Z-Report kas terekam.");
      setShowCloseModal(false);
      setClosingCash("");
      setCloseNotes("");
      fetchData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal mengakhiri shift.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <AppShell allowedRoles={["owner", "admin", "cashier"]}>
      {/* Modal Tutup Shift & Hitung Kas Laci */}
      {showCloseModal && myShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-black text-slate-900">
                <Banknote size={20} className="text-rose-600" />
                Tutup Shift &amp; Rekonsiliasi Kas
              </h3>
              <button
                type="button"
                onClick={() => setShowCloseModal(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mb-4 text-xs font-semibold text-slate-500">
              Modal awal tercatat: <strong className="text-slate-900">{formatCurrency(myShift.openingCash ?? 0)}</strong>.
              Masukkan jumlah uang tunai fisik di laci saat ini untuk menghitung selisih otomatis.
            </p>
            <form onSubmit={handleConfirmEndShift} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Kas Fisik di Laci (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  placeholder="Contoh: 750000"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-black outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Catatan Shift (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Misal: Uang receh dititip ke shift malam..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                disabled={processing}
                className="w-full rounded-xl bg-rose-600 py-3 text-sm font-black text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {processing ? "Menghitung Z-Report..." : "Tutup Shift Sekarang"}
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="grid gap-6 p-4 xl:grid-cols-[430px_1fr] xl:p-6">
        <section className="space-y-5">
          <header className="rounded-[2rem] bg-slate-950 p-6 text-white shadow-xl">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-cyan-200">
              <Clock3 size={17} />
              Absensi Shift &amp; Z-Report
            </p>
            <h1 className="mt-3 text-3xl font-black tracking-tight">Kelola shift &amp; laci kas</h1>
            <p className="mt-2 text-sm text-slate-300">
              Catat modal awal saat buka shift dan hitung selisih uang tunai otomatis saat tutup shift.
            </p>
          </header>

          <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-cyan-700">Shift saya</p>
                <h2 className="mt-2 text-2xl font-black text-slate-950">{displayName}</h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">{role}</p>
              </div>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-cyan-100 text-cyan-700">
                <CheckCircle2 size={23} />
              </span>
            </div>

            <div className="mt-5 rounded-3xl bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Status</p>
              <p className="mt-2 text-xl font-black text-slate-950">
                {myShift ? "Sedang menjalankan shift" : "Belum mulai shift"}
              </p>
              {myShift ? (
                <div className="mt-2 space-y-1 text-sm font-semibold text-slate-600">
                  <p>Mulai: {formatDateTime(myShift.startedAt)}</p>
                  <p>Modal Awal: <span className="font-black text-slate-900">{formatCurrency(myShift.openingCash ?? 0)}</span></p>
                </div>
              ) : (
                <div className="mt-3">
                  <label className="block text-xs font-bold text-slate-600">
                    Modal Awal Laci Kas (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={openingCash || ""}
                    onChange={(e) => setOpeningCash(Number(e.target.value))}
                    placeholder="0 (mis. 200000)"
                    className="mt-1.5 w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-base font-black text-slate-900 outline-none focus:border-cyan-400"
                  />
                </div>
              )}
            </div>

            {lastSummary && (
              <div className="mt-4 space-y-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-900">
                <p className="text-sm font-black">Ringkasan Z-Report Shift</p>
                <div className="flex justify-between">
                  <span>Total Transaksi</span>
                  <span className="font-black">{lastSummary.trxCount} trx</span>
                </div>
                <div className="flex justify-between">
                  <span>Penjualan Cash / QRIS / Debit</span>
                  <span className="font-black">
                    {formatCurrency(lastSummary.cashSales)} / {formatCurrency(lastSummary.qrisSales)} / {formatCurrency(lastSummary.debitSales)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Ekspektasi Kas Laci</span>
                  <span className="font-black">{formatCurrency(lastSummary.expectedCash)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Kas Fisik Disetor</span>
                  <span className="font-black">{formatCurrency(lastSummary.closingCash)}</span>
                </div>
                <div className="flex justify-between border-t border-emerald-200 pt-1.5 text-sm font-black">
                  <span>Selisih Kas</span>
                  <span className={lastSummary.cashDifference < 0 ? "text-rose-600" : "text-emerald-700"}>
                    {lastSummary.cashDifference >= 0 ? "+" : ""}
                    {formatCurrency(lastSummary.cashDifference)}
                  </span>
                </div>
              </div>
            )}

            {message ? (
              <div className="mt-4 rounded-2xl bg-cyan-50 p-3 text-sm font-semibold text-cyan-800">
                {message}
              </div>
            ) : null}

            <div className="mt-5 flex gap-2">
              {myShift ? (
                <button
                  type="button"
                  onClick={() => setShowCloseModal(true)}
                  disabled={processing}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-3 font-black text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  <LogOut size={18} />
                  Akhiri Shift &amp; Hitung Kas
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartShift}
                  disabled={processing}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 py-3 font-black text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <PlayCircle size={18} />
                  {processing ? "Memproses..." : "Mulai Shift"}
                </button>
              )}
            </div>
          </section>
        </section>

        <section className="space-y-5">
          <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.18em] text-cyan-700">Live shift</p>
                <h2 className="mt-2 text-2xl font-black text-slate-950">Cashier aktif</h2>
                <p className="text-sm text-slate-500">{displayedActiveShifts.length} orang sedang menjalankan shift</p>
              </div>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-950 text-white">
                <UsersRound size={23} />
              </span>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {displayedActiveShifts.length ? (
                displayedActiveShifts.map((shift) => (
                  <div key={shift.id} className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-black text-slate-950">{shift.userName}</p>
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">
                          {shift.role}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700">
                        Aktif
                      </span>
                    </div>
                    <p className="mt-3 text-xs font-semibold text-slate-500">
                      Mulai: {formatDateTime(shift.startedAt)}
                    </p>
                    <p className="mt-1 text-xs font-bold text-slate-700">
                      Modal Awal: {formatCurrency(shift.openingCash ?? 0)}
                    </p>
                  </div>
                ))
              ) : (
                <div className="rounded-3xl border border-dashed border-slate-300 p-8 text-center text-sm font-semibold text-slate-500 md:col-span-2 xl:col-span-3">
                  Belum ada cashier yang menjalankan shift.
                </div>
              )}
            </div>
          </div>

          {isManager ? (
            <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold uppercase tracking-[0.18em] text-cyan-700">Rekonsiliasi &amp; Absensi</p>
                  <h2 className="mt-2 text-2xl font-black text-slate-950">Riwayat shift cashier</h2>
                  <p className="text-sm text-slate-500">
                    {attendanceHistory.length} data shift terakhir tercatat.
                  </p>
                </div>
                <span className="flex size-12 items-center justify-center rounded-2xl bg-cyan-100 text-cyan-700">
                  <History size={23} />
                </span>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-[0.16em] text-slate-400">
                    <tr>
                      <th className="py-3">Cashier</th>
                      <th>Status</th>
                      <th>Waktu &amp; Durasi</th>
                      <th className="text-right">Modal Awal</th>
                      <th className="text-right">Ekspektasi</th>
                      <th className="text-right">Kas Fisik</th>
                      <th className="text-right">Selisih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendanceHistory.map((shift) => {
                      const diff = shift.cashDifference ?? 0;
                      return (
                        <tr key={shift.id} className="font-semibold text-slate-700">
                          <td className="py-4">
                            <p className="font-black text-slate-950">{shift.userName}</p>
                            <p className="text-xs uppercase tracking-[0.14em] text-cyan-700">{shift.role}</p>
                          </td>
                          <td>
                            <span
                              className={
                                shift.status === "active"
                                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-700"
                                  : "rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600"
                              }
                            >
                              {shift.status === "active" ? "Aktif" : "Selesai"}
                            </span>
                          </td>
                          <td className="text-xs">
                            <p>{formatDateTime(shift.startedAt)}</p>
                            <p className="text-slate-400">Durasi: {formatShiftDuration(shift)}</p>
                          </td>
                          <td className="text-right">{formatCurrency(shift.openingCash ?? 0)}</td>
                          <td className="text-right">
                            {shift.expectedCash !== undefined ? formatCurrency(shift.expectedCash) : "-"}
                          </td>
                          <td className="text-right font-black text-slate-950">
                            {shift.closingCash !== undefined ? formatCurrency(shift.closingCash) : "-"}
                          </td>
                          <td
                            className={`text-right font-black ${
                              shift.status !== "closed"
                                ? "text-slate-400"
                                : diff < 0
                                  ? "text-rose-600"
                                  : diff > 0
                                    ? "text-emerald-600"
                                    : "text-slate-700"
                            }`}
                          >
                            {shift.status === "closed"
                              ? `${diff >= 0 ? "+" : ""}${formatCurrency(diff)}`
                              : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {!attendanceHistory.length ? (
                  <div className="rounded-3xl border border-dashed border-slate-300 p-8 text-center text-sm font-semibold text-slate-500">
                    Belum ada riwayat absensi cashier.
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </AppShell>
  );
}
