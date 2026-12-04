"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useFeedback } from "@/components/UiFeedback";
import { formatRupiah } from "@/lib/format";
import {
  APPLIES_LABEL,
  BILLING_LABEL,
  GROUP_BILLING_LABEL,
  planSummary,
  type AppliesTo,
  type BillingType,
  type GroupBilling,
  type PricingPlan,
} from "@/lib/pricing";

const inputClass =
  "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400";

const emptyForm = {
  name: "",
  billing_type: "MONTHLY" as BillingType,
  amount: "" as string,
  sessions_included: "" as string,
  applies_to: "ANY" as AppliesTo,
  group_billing: "PER_STUDENT" as GroupBilling,
  is_active: true,
};

export default function PricingPage() {
  const { toast, confirm } = useFeedback();
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [usage, setUsage] = useState<Record<string, number>>({});

  const fetchData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', session.user.id).single() as { data: { tenant_id: string } | null };
    if (!profile) return;
    setTenantId(profile.tenant_id);
    const { data } = await supabase.from('pricing_plans').select('*').eq('tenant_id', profile.tenant_id).order('created_at', { ascending: false }) as { data: PricingPlan[] | null };
    setPlans(data ?? []);

    // Berapa siswa aktif memakai tiap tarif — dipakai untuk hitungan patungan.
    // Sumber utama: pendaftaran mapel (satu siswa bisa ikut beberapa tarif).
    const counts: Record<string, number> = {};
    const { data: subjectRows, error: subjectError } = await supabase
      .from('student_subjects')
      .select('pricing_plan_id')
      .eq('tenant_id', profile.tenant_id)
      .eq('status', 'ACTIVE') as { data: { pricing_plan_id: string | null }[] | null; error: { message: string } | null };
    if (!subjectError && subjectRows) {
      for (const row of subjectRows) {
        if (!row.pricing_plan_id) continue;
        counts[row.pricing_plan_id] = (counts[row.pricing_plan_id] ?? 0) + 1;
      }
    } else {
      const { data: studentRows } = await supabase
        .from('students')
        .select('pricing_plan_id')
        .eq('tenant_id', profile.tenant_id)
        .eq('status', 'ACTIVE') as { data: { pricing_plan_id: string | null }[] | null };
      for (const row of studentRows ?? []) {
        if (!row.pricing_plan_id) continue;
        counts[row.pricing_plan_id] = (counts[row.pricing_plan_id] ?? 0) + 1;
      }
    }
    setUsage(counts);
    setLoading(false);
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const openAdd = () => { setEditingId(null); setForm({ ...emptyForm }); setIsOpen(true); };
  const openEdit = (p: PricingPlan) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      billing_type: p.billing_type,
      amount: p.amount != null ? String(p.amount) : "",
      sessions_included: p.sessions_included ? String(p.sessions_included) : "",
      applies_to: p.applies_to,
      group_billing: p.group_billing,
      is_active: p.is_active,
    });
    setIsOpen(true);
  };

  const openDuplicate = (p: PricingPlan) => {
    setEditingId(null);
    setForm({
      name: `${p.name} (Salinan)`,
      billing_type: p.billing_type,
      amount: p.amount != null ? String(p.amount) : "",
      sessions_included: p.sessions_included ? String(p.sessions_included) : "",
      applies_to: p.applies_to,
      group_billing: p.group_billing,
      is_active: p.is_active,
    });
    setIsOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast("Nama tarif wajib diisi.", "error");
    if (!tenantId) return toast("Tenant tidak ditemukan.", "error");
    if (Number(form.amount) < 0) return toast("Nominal tidak boleh negatif.", "error");

    const payload = {
      tenant_id: tenantId,
      name: form.name.trim(),
      billing_type: form.billing_type,
      amount: Number(form.amount) || 0,
      sessions_included: form.sessions_included ? Number(form.sessions_included) : null,
      applies_to: form.applies_to,
      group_billing: form.group_billing,
      is_active: form.is_active,
    };

    setIsSubmitting(true);
    try {
      const { error } = editingId
        ? await supabase.from('pricing_plans').update(payload as never).eq('id', editingId)
        : await supabase.from('pricing_plans').insert(payload as never);
      if (error) throw error;
      setIsOpen(false);
      await fetchData();
      toast(editingId ? "Tarif diperbarui." : "Tarif ditambahkan.", "success");
    } catch (error: unknown) {
      const msg = (error as Error).message || "";
      toast(
        msg.includes("pricing_plans") || msg.includes("does not exist")
          ? "Tabel pricing_plans belum ada. Jalankan migrasi 010_faseA_pricing_plans.sql di Supabase."
          : "Gagal menyimpan tarif: " + msg,
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleActive = async (p: PricingPlan) => {
    const { error } = await supabase.from('pricing_plans').update({ is_active: !p.is_active } as never).eq('id', p.id);
    if (error) return toast(error.message, "error");
    setPlans((prev) => prev.map((row) => (row.id === p.id ? { ...row, is_active: !p.is_active } : row)));
  };

  const handleDelete = async (p: PricingPlan) => {
    const ok = await confirm({
      title: "Hapus Tarif",
      message: `Hapus tarif "${p.name}"? Siswa yang memakai tarif ini akan beralih ke tarif manual (nominalnya tetap tersimpan).`,
      confirmLabel: "Ya, Hapus",
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('pricing_plans').delete().eq('id', p.id);
    if (error) return toast(error.message, "error");
    setPlans((prev) => prev.filter((row) => row.id !== p.id));
    toast("Tarif dihapus.", "success");
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Tarif & Paket</h1>
          <p className="text-sm text-slate-500 mt-1">
            Simpan tarif sekali, pakai berulang saat menambah siswa. Tidak perlu mengetik nominal lagi.
          </p>
        </div>
        <button onClick={openAdd} className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2">
          <i className="ti ti-plus text-lg" />
          Tambah Tarif
        </button>
      </div>

      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50">
                {["Nama Tarif", "Jenis", "Nominal", "Untuk", "Dipakai", "Status", ""].map((h, i) => (
                  <th key={h} className={`px-6 py-4 text-[11px] font-bold uppercase text-slate-400 ${i === 6 ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100/80">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i}><td colSpan={7} className="px-6 py-4"><div className="h-5 bg-slate-100 rounded animate-pulse" /></td></tr>
                ))
              ) : plans.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
                      <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-3 border border-slate-100">
                        <i className="ti ti-tag text-3xl text-slate-300" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-700">Belum ada tarif</h3>
                      <p className="text-slate-600 text-sm max-w-xs mt-1">
                        Buat tarif seperti &quot;Privat SMA — Bulanan Rp 400.000&quot; atau &quot;Grup 3 anak — per sesi&quot;.
                      </p>
                      <button onClick={openAdd} className="mt-5 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2">
                        <i className="ti ti-plus text-lg" />
                        Tambah Tarif
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                plans.map((p) => (
                  <tr key={p.id} className={`hover:bg-slate-50/80 group ${p.is_active ? "" : "opacity-60"}`}>
                    <td className="px-6 py-4">
                      <div className="text-sm font-bold text-slate-800">{p.name}</div>
                      <div className="text-[11px] text-slate-500">{planSummary(p)}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${p.billing_type === "MONTHLY" ? "bg-brand-50 text-brand-700" : "bg-warning-50 text-warning-700"}`}>
                        {BILLING_LABEL[p.billing_type]}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm font-semibold text-slate-800">{formatRupiah(Number(p.amount))}</div>
                      {p.group_billing === "SPLIT_EQUAL" && p.applies_to !== "INDIVIDUAL" && (usage[p.id] ?? 0) > 1 && (
                        <div className="text-[11px] text-slate-500">
                          ÷ {usage[p.id]} anak = <span className="font-semibold text-brand-700">{formatRupiah(Math.ceil(Number(p.amount) / (usage[p.id] || 1)))}</span> /anak
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      <div>{APPLIES_LABEL[p.applies_to]}</div>
                      {p.applies_to !== "INDIVIDUAL" && <div className="text-[11px] text-slate-500">{GROUP_BILLING_LABEL[p.group_billing]}</div>}
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-slate-600">
                      {usage[p.id] ? `${usage[p.id]} siswa` : <span className="text-slate-400">belum dipakai</span>}
                    </td>
                    <td className="px-6 py-4">
                      <button onClick={() => toggleActive(p)} className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${p.is_active ? "bg-success-50 text-success-700" : "bg-slate-100 text-slate-600"}`}>
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => openEdit(p)} title="Edit" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 flex items-center justify-center hover:border-brand-300 hover:text-brand-600">
                          <i className="ti ti-pencil text-base" />
                        </button>
                        <button onClick={() => openDuplicate(p)} title="Duplikat" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 flex items-center justify-center hover:border-brand-300 hover:text-brand-600">
                          <i className="ti ti-copy text-base" />
                        </button>
                        <button onClick={() => handleDelete(p)} title="Hapus" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-danger-500 flex items-center justify-center hover:bg-danger-50">
                          <i className="ti ti-trash text-base" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-600 leading-relaxed space-y-2">
        <div className="font-bold text-slate-800 text-sm">Cara kerja tarif</div>
        <p>
          Tarif hanya <strong>template</strong>. Saat siswa didaftarkan, nominal dan jenisnya disalin ke data siswa, jadi mengubah tarif di sini
          tidak mengubah tagihan lama. Tarif nonaktif tetap tersimpan tetapi tidak muncul di form siswa.
        </p>
        <p>
          <strong>Per anak</strong>: setiap siswa ditagih nominal penuh. <strong>Patungan</strong>: total tarif dibagi rata ke semua siswa aktif
          yang memakai tarif itu — contoh tarif Rp 600.000 dipakai 3 siswa = Rp 200.000/anak. Tagihan tetap diterbitkan per siswa.
        </p>
        <p>
          <strong>Per sesi</strong> belum masuk Auto-Generate bulanan; tagihannya menyusul dari data kehadiran. Sementara ini tagih manual dari menu Tagihan.
        </p>
      </div>

      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">{editingId ? "Edit Tarif" : "Tambah Tarif"}</h3>
              <button onClick={() => setIsOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400">
                <i className="ti ti-x" />
              </button>
            </div>
            <form noValidate onSubmit={handleSubmit} className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
              <div className="sm:col-span-2 flex flex-col gap-2">
                <label className="text-sm font-semibold text-slate-700">Nama Tarif *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} placeholder="Privat SMA — 1x/minggu" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-semibold text-slate-700">Jenis Penagihan</label>
                <select value={form.billing_type} onChange={(e) => setForm({ ...form, billing_type: e.target.value as BillingType })} className={inputClass}>
                  <option value="MONTHLY">Bulanan (flat)</option>
                  <option value="PER_SESSION">Per sesi / pertemuan</option>
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-semibold text-slate-700">
                  Nominal (Rp) {form.billing_type === "PER_SESSION" ? "per sesi" : "per bulan"}
                </label>
                <input type="number" min={0} placeholder="150000" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputClass} />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-semibold text-slate-700">Jumlah Sesi (opsional)</label>
                <input type="number" min={1} value={form.sessions_included} onChange={(e) => setForm({ ...form, sessions_included: e.target.value })} className={inputClass} placeholder="4" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-semibold text-slate-700">Berlaku Untuk</label>
                <select value={form.applies_to} onChange={(e) => setForm({ ...form, applies_to: e.target.value as AppliesTo })} className={inputClass}>
                  <option value="ANY">Individu & grup</option>
                  <option value="INDIVIDUAL">Individu saja</option>
                  <option value="GROUP">Grup saja</option>
                </select>
              </div>
              {form.applies_to !== "INDIVIDUAL" && (
                <div className="sm:col-span-2 flex flex-col gap-2">
                  <label className="text-sm font-semibold text-slate-700">Penagihan Grup</label>
                  <select value={form.group_billing} onChange={(e) => setForm({ ...form, group_billing: e.target.value as GroupBilling })} className={inputClass}>
                    <option value="PER_STUDENT">Per anak — setiap anak ditagih nominal penuh</option>
                    <option value="SPLIT_EQUAL">Patungan — total biaya dibagi rata antar anggota</option>
                  </select>
                </div>
              )}
              <label className="sm:col-span-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="w-4 h-4 rounded border-slate-300 text-brand-600" />
                Tampilkan di form tambah siswa
              </label>
              <div className="sm:col-span-2 flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setIsOpen(false)} className="px-5 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-100">Batal</button>
                <button type="submit" disabled={isSubmitting} className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60">
                  {isSubmitting ? "Menyimpan..." : "Simpan Tarif"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
