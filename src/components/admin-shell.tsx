"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Store,
  UsersRound,
  ChevronRight,
  Wallet,
  Bell,
  MessageSquareWarning,
} from "lucide-react";
import { useAuth } from "@/components/app-provider";
import { BrandMark } from "@/components/brand-mark";
import { clsx } from "clsx";

const navItems = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/tenants", label: "Tenants", icon: Building2, exact: false },
  { href: "/admin/users", label: "Users", icon: UsersRound, exact: false },
  { href: "/admin/plans", label: "Plans", icon: CreditCard, exact: false },
  { href: "/admin/payments", label: "Pembayaran", icon: Wallet, exact: false },
  { href: "/admin/notifications", label: "Notifikasi", icon: Bell, exact: false },
  { href: "/admin/feedbacks", label: "Feedbacks", icon: MessageSquareWarning, exact: false },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const { isSuperAdmin, logout, isAuthLoaded, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isAuthLoaded) return;
    if (!user || !isSuperAdmin) {
      router.replace("/login");
    }
  }, [isAuthLoaded, isSuperAdmin, user, router]);

  // Don't render children until auth is confirmed — prevents pages from
  // firing fetch() with a stale token before the cookie is refreshed by /api/auth/me
  if (!mounted || !isAuthLoaded || !isSuperAdmin) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="size-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 animate-pulse" />
          <p className="text-sm font-bold text-slate-400">Memverifikasi akses…</p>
        </div>
      </div>
    );
  }


  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col fixed left-0 top-0 h-full border-r border-slate-200/60 bg-white/80 backdrop-blur-xl z-30 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
        {/* Logo */}
        <div className="px-6 py-6 border-b border-slate-100/80">
          <Link href="/admin" aria-label="Bro-POS Admin" className="group flex flex-col gap-2">
            <BrandMark />
            <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 px-2.5 py-0.5 shadow-sm ring-1 ring-indigo-500/20 transition-transform group-hover:scale-105">
              <ShieldCheck size={10} className="text-white" />
              <span className="text-[10px] font-black uppercase tracking-widest text-white">Super Admin</span>
            </div>
          </Link>
        </div>

        {/* Nav */}
        <nav className="no-scrollbar flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={clsx(
                  "group flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-200",
                  active
                    ? "bg-slate-900 text-white shadow-md shadow-slate-900/10 ring-1 ring-slate-900/5"
                    : "text-slate-500 hover:bg-slate-100/80 hover:text-slate-900"
                )}
              >
                <Icon size={18} className={clsx("transition-transform duration-200", active ? "scale-110" : "group-hover:scale-110 group-hover:text-indigo-500")} />
                <span className="flex-1">{item.label}</span>
                {active && <ChevronRight size={14} className="opacity-60" />}
              </Link>
            );
          })}
        </nav>

        {/* User + Actions */}
        <div className="px-4 pb-6 space-y-2 border-t border-slate-100/80 pt-4 bg-slate-50/50">
          {/* User info */}
          <div className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200/50">
            <div className="flex items-center gap-3">
              <div className="size-9 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-black flex-shrink-0 shadow-inner">
                {user?.name?.charAt(0).toUpperCase() ?? "A"}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{user?.name ?? "Admin"}</p>
                <p className="text-[10px] font-medium text-slate-500 truncate">{user?.email}</p>
              </div>
            </div>
          </div>
          <Link
            href="/"
            className="group flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition-all hover:bg-slate-50 hover:text-slate-900"
          >
            <Store size={16} className="transition-transform group-hover:scale-110" />
            Kembali ke POS
          </Link>
          <button
            type="button"
            onClick={logout}
            className="group flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100/80 px-4 py-2.5 text-sm font-semibold text-slate-600 transition-all hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut size={16} className="transition-transform group-hover:-translate-x-1" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 flex items-center gap-4 shadow-sm">
        <Link href="/admin" className="flex-shrink-0"><BrandMark /></Link>
        <nav className="no-scrollbar flex gap-1 flex-1 overflow-x-auto items-center justify-end pb-1 scroll-smooth">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href}
                className={clsx("rounded-xl p-2 transition flex-shrink-0", active ? "bg-slate-900 text-white shadow-sm" : "text-slate-500 hover:bg-slate-100")}>
                <Icon size={18} />
              </Link>
            );
          })}
          <button onClick={logout} className="rounded-xl p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition flex-shrink-0 ml-1">
            <LogOut size={18} />
          </button>
        </nav>
      </div>

      {/* Main */}
      <main className="flex-1 lg:ml-64 min-w-0 lg:pt-0 pt-14">
        {children}
      </main>
    </div>
  );
}
