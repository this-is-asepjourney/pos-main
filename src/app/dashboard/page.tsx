"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/format";
import { AppShell } from "@/components/app-shell";
import { StatCard } from "@/components/stat-card";
import { getDashboardStats } from "@/services/dashboard-service";
import type { DashboardStats } from "@/types/pos";
import {
  AlertTriangle,
  Banknote,
  PackageX,
  Receipt,
  TrendingUp,
  Wallet,
} from "lucide-react";

const RANGE_OPTIONS = [
  { days: 1, label: "Hari Ini" },
  { days: 7, label: "7 Hari" },
  { days: 14, label: "14 Hari" },
  { days: 30, label: "30 Hari" },
];

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(7);

  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      try {
        const data = await getDashboardStats(days);
        if (active) setStats(data);
      } catch (error) {
        console.error("Gagal memuat stats:", error);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchStats();

    const interval = setInterval(fetchStats, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [days]);

  if (loading || !stats) {
    return (
      <AppShell allowedRoles={["owner", "admin"]}>
        <div className="p-6">
          <p className="font-semibold text-slate-500">Memuat dashboard analitik...</p>
        </div>
      </AppShell>
    );
  }

  const dailyTrend = stats.dailyTrend ?? [];
  const paymentBreakdown = stats.paymentBreakdown ?? [];
  const lowStockItems = stats.lowStockItems ?? [];

  return (
    <AppShell allowedRoles={["owner", "admin"]}>
      <div className="p-4 lg:p-8">
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-600">
              Bro-POS v2.5 Analytics (WIB)
            </p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">
              Dashboard Bisnis
            </h1>
            <p className="mt-1 text-slate-500">
              Ringkasan omzet, estimasi laba kotor (HPP), metode bayar, dan stok menipis
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setDays(opt.days)}
                className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  days === opt.days
                    ? "bg-slate-950 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            title="Omzet Hari Ini"
            value={formatCurrency(stats.todayRevenue)}
            icon={<Banknote size={20} className="text-emerald-500" />}
          />
          <StatCard
            title="Laba Kotor Hari Ini"
            value={formatCurrency(stats.todayProfit ?? 0)}
            icon={<Wallet size={20} className="text-indigo-500" />}
          />
          <StatCard
            title="Transaksi Hari Ini"
            value={stats.todayTransactions}
            icon={<Receipt size={20} className="text-blue-500" />}
          />
          <StatCard
            title="Rata-rata Transaksi"
            value={formatCurrency(stats.averageTransaction)}
            icon={<TrendingUp size={20} className="text-cyan-500" />}
          />
          <StatCard
            title="Stok Menipis (≤10)"
            value={stats.lowStockCount}
            icon={<PackageX size={20} className="text-rose-500" />}
          />
        </div>

        {/* Grafik Analitik Recharts */}
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-slate-950">
                  Tren Omzet &amp; Laba ({days} Hari Terakhir)
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  Total periode: {formatCurrency(stats.rangeRevenue ?? 0)} • Laba:{" "}
                  {formatCurrency(stats.rangeProfit ?? 0)} ({stats.rangeTransactions ?? 0} trx)
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="#64748b" />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="#64748b"
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}rb` : String(v))}
                  />
                  <Tooltip
                    formatter={(value: any, name: any) => [
                      formatCurrency(Number(value) || 0),
                      name === "revenue" ? "Omzet" : "Laba Kotor",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#profGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-black text-slate-950">Metode Pembayaran</h2>
            <p className="mb-4 text-xs font-semibold text-slate-500">
              Distribusi omzet {days} hari terakhir
            </p>
            {paymentBreakdown.length > 0 ? (
              <>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={paymentBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="method" tick={{ fontSize: 11 }} stroke="#64748b" />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        stroke="#64748b"
                        tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}rb` : String(v))}
                      />
                      <Tooltip formatter={(value: any) => [formatCurrency(Number(value) || 0), "Omzet"]} />
                      <Bar dataKey="revenue" fill="#4f46e5" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-4 space-y-2">
                  {paymentBreakdown.map((pm) => (
                    <div
                      key={pm.method}
                      className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold"
                    >
                      <span className="uppercase text-slate-700">
                        {pm.method} ({pm.count} trx)
                      </span>
                      <span className="text-slate-950">{formatCurrency(pm.revenue)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-12 text-center text-sm font-semibold text-slate-400">
                Belum ada transaksi di periode ini.
              </p>
            )}
          </section>
        </div>

        {/* Produk Terlaris, Stok Menipis, Transaksi Terakhir */}
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-black text-slate-950">Produk Terlaris</h2>
            <div className="space-y-4">
              {stats.topProducts.map((product) => (
                <div key={product.name} className="flex items-center justify-between">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-bold text-slate-900">{product.name}</p>
                    {product.profit !== undefined && product.profit > 0 && (
                      <p className="text-xs font-semibold text-emerald-600">
                        Laba: {formatCurrency(product.profit)}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-black text-cyan-600">{product.qty} terjual</p>
                    <p className="text-xs font-semibold text-slate-400">
                      {formatCurrency(product.revenue)}
                    </p>
                  </div>
                </div>
              ))}
              {stats.topProducts.length === 0 && (
                <p className="text-sm font-semibold text-slate-400">Belum ada data penjualan</p>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-950">
                <AlertTriangle size={18} className="text-rose-500" />
                Perlu Restock
              </h2>
              <Link href="/products" className="text-xs font-black text-cyan-600 hover:underline">
                Kelola →
              </Link>
            </div>
            <div className="space-y-3">
              {lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-2xl bg-rose-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                    <p className="text-[11px] font-semibold text-slate-500">{item.categoryName}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-rose-600 px-2.5 py-1 text-xs font-black text-white">
                    Sisa {item.stock}
                  </span>
                </div>
              ))}
              {lowStockItems.length === 0 && (
                <p className="text-sm font-semibold text-emerald-600">
                  Semua stok produk dalam kondisi aman!
                </p>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-950">Transaksi Terakhir</h2>
              <Link href="/transactions" className="text-xs font-black text-cyan-600 hover:underline">
                Semua →
              </Link>
            </div>
            <div className="space-y-4">
              {stats.recentTransactions.map((trx) => (
                <div key={trx.id} className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-slate-900">{trx.invoiceCode}</p>
                    <p className="text-xs font-semibold text-slate-400">
                      {trx.userName} • {trx.paymentMethod.toUpperCase()}
                      {trx.status !== "completed" ? ` • ${trx.status.toUpperCase()}` : ""}
                    </p>
                  </div>
                  <p className="font-black text-slate-950">{formatCurrency(trx.totalPrice)}</p>
                </div>
              ))}
              {stats.recentTransactions.length === 0 && (
                <p className="text-sm font-semibold text-slate-400">Belum ada transaksi</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
