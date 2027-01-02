"use client";

import { FormEvent, useEffect, useState } from "react";
import { Award, PencilLine, Plus, Search, Trash2, UsersRound, X } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { SuccessPopup } from "@/components/success-popup";
import { formatCurrency } from "@/lib/format";
import {
  createCustomer,
  deleteCustomer,
  getCustomers,
  updateCustomer,
} from "@/services/customer-service";
import type { Customer } from "@/types/pos";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [successPopup, setSuccessPopup] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchList = async (q?: string) => {
    try {
      const data = await getCustomers(q);
      setCustomers(data);
    } catch (err) {
      console.error("Gagal memuat pelanggan:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => fetchList(query), 250);
    return () => clearTimeout(t);
  }, [query]);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setPhone("");
    setEmail("");
    setNotes("");
    setErrorMsg("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setErrorMsg("");
    try {
      if (editingId) {
        await updateCustomer(editingId, { name, phone, email, notes });
        setSuccessPopup("Data pelanggan berhasil diperbarui.");
      } else {
        await createCustomer({ name, phone, email, notes });
        setSuccessPopup("Pelanggan baru berhasil ditambahkan.");
      }
      resetForm();
      fetchList(query);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan pelanggan.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (c: Customer) => {
    setEditingId(c.id);
    setName(c.name);
    setPhone(c.phone ?? "");
    setEmail(c.email ?? "");
    setNotes(c.notes ?? "");
    setErrorMsg("");
  };

  const handleDelete = async (c: Customer) => {
    if (!confirm(`Hapus pelanggan "${c.name}"?`)) return;
    try {
      await deleteCustomer(c.id);
      setSuccessPopup("Pelanggan berhasil dihapus.");
      fetchList(query);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menghapus pelanggan.");
    }
  };

  const totalPoints = customers.reduce((s, c) => s + c.points, 0);

  return (
    <AppShell allowedRoles={["owner", "admin", "cashier"]}>
      <SuccessPopup message={successPopup} onClose={() => setSuccessPopup("")} />
      <div className="grid gap-6 p-4 xl:grid-cols-[400px_1fr] xl:p-6">
        <section className="space-y-4">
          <div className="rounded-[2rem] bg-slate-950 p-6 text-white shadow-xl">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-cyan-200">
              <UsersRound size={17} />
              CRM &amp; Loyalty v2.5
            </p>
            <h1 className="mt-3 text-3xl font-black tracking-tight">Data Pelanggan</h1>
            <p className="mt-2 text-sm text-slate-300">
              Setiap transaksi member otomatis mendapat <strong>1 poin per Rp10.000</strong> belanja.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="text-[11px] text-slate-400">Total Member</p>
                <p className="mt-1 text-xl font-black">{customers.length}</p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3">
                <p className="text-[11px] text-slate-400">Total Poin Aktif</p>
                <p className="mt-1 text-xl font-black text-amber-300">{totalPoints}</p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-slate-950">
                {editingId ? "Edit Pelanggan" : "Tambah Pelanggan"}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600">
                {errorMsg}
              </p>
            )}

            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap pelanggan *"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-cyan-400"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="No. WhatsApp / HP (mis. 0812...)"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-cyan-400"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (opsional)"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-cyan-400"
            />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan (opsional)"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-cyan-400"
            />

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 py-3 text-sm font-black text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Plus size={16} />
              {saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Tambah Pelanggan"}
            </button>
          </form>
        </section>

        <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-xl font-black text-slate-950">Daftar Member</h2>
            <div className="relative w-full sm:w-72">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama / no HP..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm font-semibold outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Kontak</th>
                  <th className="px-4 py-3 text-right">Kunjungan</th>
                  <th className="px-4 py-3 text-right">Total Belanja</th>
                  <th className="px-4 py-3 text-right">Poin</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      Memuat pelanggan...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      Belum ada data pelanggan.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <p className="font-black text-slate-900">{c.name}</p>
                        {c.notes && <p className="text-xs text-slate-400">{c.notes}</p>}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                        <p>{c.phone || "-"}</p>
                        {c.email && <p className="text-slate-400">{c.email}</p>}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-700">
                        {c.visitCount}x
                      </td>
                      <td className="px-4 py-3.5 text-right font-black text-slate-900">
                        {formatCurrency(c.totalSpent)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-800">
                          <Award size={12} />
                          {c.points}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(c)}
                            className="rounded-xl bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
                            title="Edit"
                          >
                            <PencilLine size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(c)}
                            className="rounded-xl bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                            title="Hapus"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
