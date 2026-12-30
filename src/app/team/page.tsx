"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { formatDateTime } from "@/lib/format";
import { Users, Plus, Shield, User, Loader2, X } from "lucide-react";
import type { Member } from "@/types/pos";
import { clsx } from "clsx";
import { useAuth } from "@/components/app-provider";

export default function TeamPage() {
  const { role, tenantId } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "cashier"
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (tenantId) {
      fetchMembers();
    }
  }, [tenantId]);

  const fetchMembers = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/team");
      if (res.ok) {
        const data = await res.json();
        setMembers(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          branchIds: ["*"], // default full access for now
        }),
      });

      if (res.ok) {
        alert("Karyawan berhasil ditambahkan!");
        setShowModal(false);
        setFormData({ name: "", email: "", password: "", role: "cashier" });
        fetchMembers();
      } else {
        const d = await res.json();
        alert("Gagal: " + d.error);
      }
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell allowedRoles={["owner", "admin"]}>
      <div className="flex h-full flex-col">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-8 py-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-100 p-2.5 text-cyan-600">
              <Users size={24} />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900">Karyawan & Tim</h1>
              <p className="text-sm font-medium text-slate-500">
                Kelola akses karyawan untuk toko Anda
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-cyan-700 shadow-sm"
          >
            <Plus size={18} />
            Tambah Karyawan
          </button>
        </header>

        {/* Content */}
        <div className="flex-1 overflow-auto bg-slate-50 p-8">
          <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {loading ? (
              <div className="flex py-20 justify-center">
                <Loader2 className="animate-spin text-slate-400" size={32} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-4 font-bold">Nama Karyawan</th>
                      <th className="px-6 py-4 font-bold">Email</th>
                      <th className="px-6 py-4 font-bold">Peran (Role)</th>
                      <th className="px-6 py-4 font-bold">Status</th>
                      <th className="px-6 py-4 font-bold">Bergabung Sejak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.map((member) => (
                      <tr key={member.id} className="hover:bg-slate-50/50 transition">
                        <td className="px-6 py-4 font-bold text-slate-900 flex items-center gap-3">
                          <div className={clsx(
                            "flex h-9 w-9 items-center justify-center rounded-full text-white font-bold",
                            member.role === 'owner' ? "bg-amber-500" : 
                            member.role === 'admin' ? "bg-indigo-500" : "bg-emerald-500"
                          )}>
                            {member.name.charAt(0).toUpperCase()}
                          </div>
                          {member.name}
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-500">{member.email}</td>
                        <td className="px-6 py-4">
                          <span className={clsx(
                            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider",
                            member.role === 'owner' ? "bg-amber-100 text-amber-700" :
                            member.role === 'admin' ? "bg-indigo-100 text-indigo-700" :
                            "bg-emerald-100 text-emerald-700"
                          )}>
                            {member.role === 'owner' && <Shield size={12} />}
                            {member.role === 'admin' && <Shield size={12} />}
                            {member.role === 'cashier' && <User size={12} />}
                            {member.role}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={clsx(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold capitalize",
                            member.status === 'active' ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"
                          )}>
                            {member.status === 'active' ? "Aktif" : "Non-aktif"}
                          </span>
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-500">
                          {formatDateTime(member.joinedAt)}
                        </td>
                      </tr>
                    ))}
                    {members.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-slate-500 font-medium">
                          Belum ada karyawan yang ditambahkan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-[2rem] bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-5">
              <h3 className="text-lg font-black text-slate-900">Tambah Karyawan Baru</h3>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
              >
                <X size={18} />
              </button>
            </div>
            
            <form onSubmit={handleAddEmployee} className="p-6">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">Nama Lengkap</label>
                  <input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Budi Santoso"
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 font-medium transition focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">Alamat Email</label>
                  <input
                    required
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="budi@example.com"
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 font-medium transition focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">Password Baru</label>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 font-medium transition focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-slate-700">Peran (Role)</label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className={clsx(
                      "flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 font-bold transition",
                      formData.role === "cashier" ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-100 bg-slate-50 text-slate-500 hover:bg-slate-100"
                    )}>
                      <input 
                        type="radio" 
                        name="role" 
                        value="cashier" 
                        className="sr-only"
                        checked={formData.role === "cashier"}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      />
                      <User size={16} />
                      Kasir
                    </label>
                    <label className={clsx(
                      "flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 font-bold transition",
                      formData.role === "admin" ? "border-indigo-500 bg-indigo-50 text-indigo-700" : "border-slate-100 bg-slate-50 text-slate-500 hover:bg-slate-100"
                    )}>
                      <input 
                        type="radio" 
                        name="role" 
                        value="admin" 
                        className="sr-only"
                        checked={formData.role === "admin"}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      />
                      <Shield size={16} />
                      Admin
                    </label>
                  </div>
                  <p className="mt-2 text-xs font-medium text-slate-500">
                    * Kasir hanya dapat mengakses halaman transaksi, shift, dan riwayat.
                  </p>
                </div>
              </div>
              
              <div className="mt-8 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 rounded-xl bg-slate-100 py-3 font-bold text-slate-600 hover:bg-slate-200 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 font-bold text-white hover:bg-cyan-700 transition disabled:opacity-70"
                >
                  {submitting ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                  Simpan Karyawan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
