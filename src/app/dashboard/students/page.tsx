"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useDebounce } from "@/lib/useDebounce";
import { logger } from "@/lib/logger";
import { useFeedback } from "@/components/UiFeedback";
import { getSubscriptionInfo, getQuotaInfo, type QuotaInfo } from "@/lib/subscription";
import { WHATSAPP_URL } from "@/lib/constants";
import { buildAccessCodeMessage, buildWaLink } from "@/lib/whatsapp";
import { formatRupiah } from "@/lib/format";
import { type PricingPlan } from "@/lib/pricing";
import {
  LEVELS, LEVEL_LABEL, classLevelsFor, formatJenjang, normalizeClassLevel,
  summarizeFeeLabel, validateStudentAcademic, validateStudentSubjects, type StudentSubjectInput,
} from "@/lib/students";
type Student = { id: string; name: string; grade: string | null; education_level: string | null; subject: string; parent_name: string; parent_email: string; phone: string | null; parent_phone: string | null; fee_amount: number; fee_type?: string | null; pricing_plan_id?: string | null; discount_amount?: number | null; family_id?: string | null; start_date?: string | null; status: string; created_at: string | null; access_code?: string | null; };
type Enrollment = { id?: string; subject: string; pricing_plan_id: string | null; fee_type: string; fee_amount: number; status?: string; billing_timing?: string | null; package_sessions?: number | null };
type SubjectRow = { subject: string; pricing_plan_id: string; fee_type: string; fee_amount: number; billing_timing: string; package_sessions: number };
const emptySubject = (fee = 0): SubjectRow => ({ subject: "", pricing_plan_id: "", fee_type: "MONTHLY", fee_amount: fee, billing_timing: "ARREAR", package_sessions: 8 });
const PAGE_SIZE = 12;
const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400";
function FormField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">{label}{required && <span className="text-danger-500 ml-1">*</span>}</label>{children}</div>;
}
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v: string) => !v || /^08\d{7,13}$/.test(v.replace(/[^0-9]/g,""));
export default function StudentsPage() {
  const { toast, confirm } = useFeedback();
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 400);
  const [statusFilter, setStatusFilter] = useState("all");
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  const [quotaTick, setQuotaTick] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({ name: "", education_level: "", grade: "", parent_name: "", parent_email: "", phone: "", discount_amount: 0, family_id: "", start_date: "" });
  const [subjects, setSubjects] = useState<SubjectRow[]>([emptySubject()]);
  const [subjectsByStudent, setSubjectsByStudent] = useState<Record<string, Enrollment[]>>({});
  const [familyOptions, setFamilyOptions] = useState<{ id: string; name: string; family_id: string | null }[]>([]);
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [planUsage, setPlanUsage] = useState<Record<string, number>>({});
  const [defaultFee, setDefaultFee] = useState(0);
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', session.user.id).single() as { data: { tenant_id: string } | null };
      if (!profile) return;
      setTenantId(profile.tenant_id);
      const { data: families } = await supabase.from("students").select("id, name, family_id").eq("tenant_id", profile.tenant_id).order("name") as { data: { id: string; name: string; family_id: string | null }[] | null };
      setFamilyOptions(families ?? []);
      let query = supabase.from('students').select('*', { count: 'exact' }).eq('tenant_id', profile.tenant_id);
      if (statusFilter !== "all") query = query.eq('status', statusFilter);
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.trim().replace(/%/g, "");
        query = query.or(`name.ilike.%${q}%,parent_name.ilike.%${q}%`);
      }
      const from = (page - 1) * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, count, error } = await query.order('name').range(from, to) as { data: Student[] | null; count: number | null; error: { message: string } | null };
      if (error) throw error;
      const rows = (data as Student[]) ?? [];
      setStudents(rows);
      setTotalCount(count ?? 0);

      // Mapel per siswa untuk kolom tabel + form edit. Tabel student_subjects baru
      // ada setelah migrasi 015 — kalau belum, pakai mapel lama di students.subject.
      const byStudent: Record<string, Enrollment[]> = {};
      if (rows.length) {
        const pageIds = rows.map((s) => s.id);
        const { data: enrollmentRows, error: enrollmentError } = await supabase
          .from('student_subjects')
          .select('id, student_id, subject, pricing_plan_id, fee_type, fee_amount, billing_timing, package_sessions')
          .in('student_id', pageIds)
          .eq('status', 'ACTIVE') as { data: (Enrollment & { student_id: string })[] | null; error: { message: string } | null };
        if (!enrollmentError && enrollmentRows) {
          for (const row of enrollmentRows) (byStudent[row.student_id] ??= []).push(row);
        } else {
          for (const s of rows) byStudent[s.id] = [{ subject: s.subject, pricing_plan_id: s.pricing_plan_id ?? null, fee_type: s.fee_type ?? "MONTHLY", fee_amount: Number(s.fee_amount) || 0 }];
        }
      }
      setSubjectsByStudent(byStudent);

      // Katalog tarif: kalau tabel belum ada (migrasi 010 belum jalan), form tetap
      // memakai input nominal manual — jadi tidak error.
      const { data: planRows, error: planError } = await supabase
        .from('pricing_plans')
        .select('*')
        .eq('tenant_id', profile.tenant_id)
        .eq('is_active', true)
        .order('billing_type')
        .order('amount', { ascending: true }) as { data: PricingPlan[] | null; error: { message: string } | null };
      setPlans(planError ? [] : (planRows ?? []));

      // Jumlah siswa aktif per tarif — untuk pratinjau nominal patungan di form.
      const usageCount: Record<string, number> = {};
      const { data: usageSubjectRows, error: usageSubjectError } = await supabase
        .from('student_subjects')
        .select('pricing_plan_id')
        .eq('tenant_id', profile.tenant_id)
        .eq('status', 'ACTIVE') as { data: { pricing_plan_id: string | null }[] | null; error: { message: string } | null };
      if (!usageSubjectError && usageSubjectRows) {
        for (const row of usageSubjectRows) {
          if (!row.pricing_plan_id) continue;
          usageCount[row.pricing_plan_id] = (usageCount[row.pricing_plan_id] ?? 0) + 1;
        }
      } else {
        const { data: usageRows } = await supabase
          .from('students')
          .select('pricing_plan_id')
          .eq('tenant_id', profile.tenant_id)
          .eq('status', 'ACTIVE') as { data: { pricing_plan_id: string | null }[] | null };
        for (const row of usageRows ?? []) {
          if (!row.pricing_plan_id) continue;
          usageCount[row.pricing_plan_id] = (usageCount[row.pricing_plan_id] ?? 0) + 1;
        }
      }
      setPlanUsage(usageCount);

      const { data: ts } = await supabase.from('teacher_settings').select('default_fee_amount').eq('tenant_id', profile.tenant_id).maybeSingle() as { data: { default_fee_amount: number | null } | null };
      setDefaultFee(Number(ts?.default_fee_amount) || 0);
    } catch (e) { logger.error("fetch students", e); } finally { setLoading(false); }
  }, [debouncedSearch, statusFilter, page]);
  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { setPage(1); }, [debouncedSearch, statusFilter]);
  // Pemakaian kuota = SEMUA siswa (aktif + nonaktif), dihitung sekali per tenant.
  useEffect(() => {
    if (!tenantId) return;
    (async () => {
      const { data: tenantRow } = await supabase
        .from('tenants')
        .select('status, trial_end, subscription_end, extra_students, plan:plan_id(name, student_limit)')
        .eq('id', tenantId)
        .single() as { data: ({ status: string; trial_end: string | null; subscription_end: string | null; extra_students: number | null; plan: { name: string; student_limit: number } | null }) | null };
      if (!tenantRow) return;
      const sub = getSubscriptionInfo(tenantRow);
      const { count } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId);
      setQuota(getQuotaInfo(count ?? 0, sub.quotaLimit));
    })();
  }, [tenantId, quotaTick]);
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: name === "discount_amount" ? Number(value) : value }));
  };
  const handleLevelChange = (level: string) => {
    setFormData(prev => ({ ...prev, education_level: level, grade: "" }));
  };
  const gradeOptions = classLevelsFor(formData.education_level);
  const planMembers = (plan: PricingPlan) => (planUsage[plan.id] ?? 0) + (editingId ? 0 : 1);
  const planShare = (plan: PricingPlan) => plan.group_billing === "SPLIT_EQUAL" && plan.applies_to !== "INDIVIDUAL"
    ? Math.ceil(Number(plan.amount) / Math.max(planMembers(plan), 1))
    : Number(plan.amount);
  const updateSubject = (index: number, patch: Partial<SubjectRow>) => {
    setSubjects(prev => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const handleSubjectPlanChange = (index: number, planId: string) => {
    const plan = plans.find(p => p.id === planId) || null;
    updateSubject(index, {
      pricing_plan_id: planId,
      // Nominal & jenis disalin dari tarif; guru tetap bisa mengubah nominalnya (diskon/khusus).
      fee_amount: plan ? planShare(plan) : subjects[index]?.fee_amount ?? 0,
      fee_type: plan ? plan.billing_type : "MONTHLY",
    });
  };
  const addSubject = () => setSubjects(prev => [...prev, emptySubject()]);
  const removeSubject = (index: number) => setSubjects(prev => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  const resetForm = () => {
    setFormData({
      name: "", education_level: "", grade: "", parent_name: "", parent_email: "", phone: "",
      discount_amount: 0, family_id: "", start_date: "",
    });
    setSubjects([emptySubject(defaultFee)]);
    setEditingId(null);
  };
  const openAdd = () => { resetForm(); setIsModalOpen(true); };
  const openEdit = (s: Student) => {
    setEditingId(s.id);
    setFormData({
      name: s.name,
      education_level: s.education_level ?? "",
      grade: normalizeClassLevel(s.education_level, s.grade) ?? "",
      parent_name: s.parent_name,
      parent_email: s.parent_email,
      phone: s.phone ?? s.parent_phone ?? "",
      discount_amount: Number(s.discount_amount) || 0,
      family_id: s.family_id ?? "",
      start_date: s.start_date ?? "",
    });
    const existing = subjectsByStudent[s.id];
    setSubjects(existing?.length
      ? existing.map((row) => ({ subject: row.subject, pricing_plan_id: row.pricing_plan_id ?? "", fee_type: row.fee_type === "PER_SESSION" ? "PER_SESSION" : "MONTHLY", fee_amount: Number(row.fee_amount) || 0, billing_timing: row.billing_timing === "PREPAID" ? "PREPAID" : "ARREAR", package_sessions: Number(row.package_sessions) || 8 }))
      : [{ subject: s.subject, pricing_plan_id: s.pricing_plan_id ?? "", fee_type: s.fee_type === "PER_SESSION" ? "PER_SESSION" : "MONTHLY", fee_amount: Number(s.fee_amount) || 0, billing_timing: "ARREAR", package_sessions: 8 }]);
    setIsModalOpen(true);
  };
  const validate = () => {
    if (!formData.name.trim() || !formData.parent_name.trim()) return "Nama dan nama wali wajib diisi.";
    const academicError = validateStudentAcademic({ education_level: formData.education_level || null, grade: formData.grade || null });
    if (academicError) return academicError;
    const subjectError = validateStudentSubjects(subjects as StudentSubjectInput[]);
    if (subjectError) return subjectError;
    if (formData.parent_email.trim() && !isEmail(formData.parent_email.trim())) return "Format email wali tidak valid.";
    if (!isPhone(formData.phone)) return "No HP harus format 08... (8-15 digit).";
    if (Number(formData.discount_amount) < 0) return "Potongan tidak boleh negatif.";
    return null;
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validate();
    if (err) return toast(err, "error");
    if (!tenantId) return toast("Tenant tidak ditemukan.", "error");
    // Pengecekan cepat di UI; server tetap memeriksa ulang (sumber kebenaran).
    if (!editingId && quota?.isFull) {
      return toast(`Kuota siswa penuh (${quota.used}/${quota.limit}). Tambah kuota lewat admin untuk mendaftarkan siswa baru.`, "error");
    }
    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sesi login tidak ditemukan.");
      const res = await fetch("/api/students", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          ...formData,
          grade: formData.grade || null,
          education_level: formData.education_level || null,
          subjects: subjects.map((row) => ({
            subject: row.subject.trim(),
            pricing_plan_id: row.pricing_plan_id || null,
            fee_type: row.fee_type,
            fee_amount: Number(row.fee_amount) || 0,
            billing_timing: row.billing_timing,
            package_sessions: Number(row.package_sessions) || 8,
          })),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.message || "Gagal menyimpan siswa.");
      setIsModalOpen(false); resetForm(); fetchData(); setQuotaTick(t => t + 1);
      toast("Data siswa disimpan.", "success");
    } catch (error: unknown) { logger.error("save student", error); toast("Gagal menyimpan: " + (error as Error).message, "error"); } finally { setIsSubmitting(false); }
  };
  const handleDelete = async (id: string) => {
    if (!(await confirm("Hapus siswa ini?"))) return;
    const { error } = await supabase.from('students').delete().eq('id', id);
    if (error) return toast(error.message, "error");
    toast("Siswa dihapus.", "success");
    fetchData();
    setQuotaTick(t => t + 1);
  };
  const toggleStatus = async (s: Student) => {
    const next = s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const { error } = await supabase.from('students').update({ status: next } as never).eq('id', s.id);
    if (error) return toast(error.message, "error");
    fetchData();
  };
  const copyAccessCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast("Kode portal disalin.", "success");
    } catch {
      toast(`Gagal menyalin. Salin manual: ${code}`, "error");
    }
  };
  const shareAccessCode = (s: Student) => {
    const phone = s.phone || s.parent_phone || "";
    if (!s.access_code || !phone) return;
    const message = buildAccessCodeMessage({
      student: s.name,
      parent: s.parent_name,
      code: s.access_code,
      portalUrl: `${window.location.origin}/ortu`,
    });
    window.open(buildWaLink(phone, message), "_blank", "noopener,noreferrer");
  };
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div><h1 className="text-2xl font-bold text-slate-900 tracking-tight">Data Siswa</h1><p className="text-sm text-slate-500 mt-1">Kelola murid, jenjang, mapel, dan kontak wali.</p></div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {quota && (quota.isFull ? (
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold bg-danger-50 border-danger-200 text-danger-700 hover:bg-danger-100"
            >
              <i className="ti ti-alert-triangle mr-1.5" />
              Kuota penuh {quota.used}/{quota.limit} · Hubungi admin
            </a>
          ) : (
            <div className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${
              quota.isNearlyFull ? 'bg-warning-50 border-warning-200 text-warning-700' : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}>
              <i className="ti ti-users mr-1.5" />
              Kuota {quota.used}/{quota.limit} siswa
              {quota.remaining > 0 && <span className="font-normal opacity-70"> · sisa {quota.remaining}</span>}
            </div>
          ))}
          <button onClick={openAdd} className="w-full sm:w-auto px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold shadow-md flex items-center justify-center gap-2"><i className="ti ti-user-plus text-lg" />Tambah Siswa</button>
        </div>
      </div>
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
        <div className="flex flex-col sm:flex-row justify-between items-center px-6 py-5 border-b border-slate-100 gap-4 bg-slate-50/50">
          <div className="relative w-full sm:max-w-md">
            <i className="ti ti-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg pointer-events-none" />
            <input type="text" placeholder="Cari nama siswa atau orang tua..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none" />
          </div>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 outline-none">
            <option value="all">Semua Status</option><option value="ACTIVE">Aktif</option><option value="INACTIVE">Tidak Aktif</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead><tr className="border-b border-slate-100 bg-white">{["Nama Siswa","Jenjang / Kelas","Mapel","Nama Wali","No. HP / WA","Tarif","Status",""].map((h,i)=><th key={h} className={`px-6 py-4 text-[11px] font-bold uppercase tracking-wider text-slate-400 ${i===7?'text-right':''}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100/80">
              {loading ? Array.from({length:4}).map((_,i)=><tr key={i}>{Array.from({length:8}).map((_,j)=><td key={j} className="px-6 py-4"><div className="h-5 bg-slate-100 rounded animate-pulse" /></td>)}</tr>)
              : students.length===0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
                      <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-3 border border-slate-100">
                        <i className="ti ti-users-group text-3xl text-slate-300" />
                      </div>
                      {debouncedSearch.trim() === "" && statusFilter === "all" ? (
                        <>
                          <h3 className="text-lg font-bold text-slate-700">Belum ada siswa</h3>
                          <p className="text-slate-600 text-sm max-w-xs mt-1">
                            Tambahkan siswa pertama Anda untuk mulai membuat jadwal dan tagihan.
                          </p>
                          <button
                            type="button"
                            onClick={openAdd}
                            className="mt-5 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold shadow-md flex items-center justify-center gap-2"
                          >
                            <i className="ti ti-user-plus text-lg" />
                            Tambah Siswa
                          </button>
                        </>
                      ) : (
                        <>
                          <h3 className="text-lg font-bold text-slate-700">Tidak ada siswa</h3>
                          <p className="text-slate-600 text-sm max-w-xs mt-1">
                            Tidak ada siswa yang cocok dengan pencarian.
                          </p>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
              : students.map(s=>{
                const enrollments = subjectsByStudent[s.id]?.length
                  ? subjectsByStudent[s.id]
                  : [{ subject: s.subject, pricing_plan_id: s.pricing_plan_id ?? null, fee_type: s.fee_type ?? "MONTHLY", fee_amount: Number(s.fee_amount) || 0 }];
                const fee = summarizeFeeLabel(enrollments);
                return (
                <tr key={s.id} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="px-6 py-4"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-sm shadow-inner shrink-0">{s.name.charAt(0).toUpperCase()}</div><div className="min-w-0"><Link prefetch={false} href={`/dashboard/students/${s.id}`} className="text-sm font-bold text-slate-800 hover:text-brand-700">{s.name}</Link>{s.access_code ? <button type="button" onClick={()=>copyAccessCode(s.access_code!)} title="Salin kode portal" className="mt-0.5 flex items-center gap-1 font-mono text-[11px] font-bold text-slate-400 hover:text-brand-600 transition-colors">{s.access_code}<i className="ti ti-copy text-[11px]" /></button> : <span className="mt-0.5 block text-[11px] text-warning-600">Kode portal belum aktif</span>}</div></div></td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      <span className={`text-sm font-semibold ${s.education_level ? "text-slate-700" : "text-slate-400"}`}>{formatJenjang(s.education_level, s.grade)}</span>
                      {!s.education_level && <span className="text-[11px] font-medium text-warning-600">Lengkapi jenjang</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1 max-w-[220px]">
                      {enrollments.slice(0, 2).map((row) => (
                        <span key={row.subject} className="text-[11px] font-semibold px-2 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-100">{row.subject}</span>
                      ))}
                      {enrollments.length > 2 && <span className="text-[11px] font-semibold px-2 py-1 rounded-full bg-slate-100 text-slate-600">+{enrollments.length - 2}</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm font-medium text-slate-600">{s.parent_name}</td>
                  <td className="px-6 py-4 text-sm font-medium text-slate-600">{s.phone || s.parent_phone || '-'}</td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col">
                      {fee.monthlyTotal > 0 ? (
                        <>
                          <span className="text-sm font-semibold text-slate-800">{formatRupiah(fee.monthlyTotal)} <span className="text-[11px] font-medium text-slate-500">/bulan</span></span>
                          {fee.perSessionCount > 0 && <span className="text-[11px] font-medium text-slate-500">+ {fee.perSessionCount} mapel per sesi</span>}
                        </>
                      ) : fee.perSessionCount > 0 ? (
                        <>
                          <span className="text-sm font-semibold text-slate-800">
                            {fee.perSessionCount > 1 ? "mulai " : ""}{formatRupiah(fee.perSessionMin)} <span className="text-[11px] font-medium text-slate-500">/sesi</span>
                          </span>
                          {fee.perSessionCount > 1 && <span className="text-[11px] font-medium text-slate-500">{fee.perSessionCount} mapel</span>}
                        </>
                      ) : (
                        <span className="text-sm font-medium text-slate-400">Belum diisi</span>
                      )}
                      {Number(s.discount_amount) > 0 && (
                        <span className="text-[11px] font-semibold text-success-600">− {formatRupiah(Number(s.discount_amount))} potongan</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4"><button onClick={()=>toggleStatus(s)} title="Toggle status" className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full ${s.status==='ACTIVE'?'bg-success-50 text-success-700':'bg-slate-100 text-slate-600'}`}>{s.status==='ACTIVE'&&<span className="w-1.5 h-1.5 rounded-full bg-success-500 shrink-0" />}{s.status==='ACTIVE'?'Aktif':'Tidak Aktif'}</button></td>
                  <td className="px-6 py-4"><div className="flex justify-end gap-2"><Link prefetch={false} href={`/dashboard/students/${s.id}`} title="Kartu siswa" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 flex items-center justify-center hover:text-brand-600 hover:border-brand-300 shadow-sm"><i className="ti ti-id-badge-2 text-base" /></Link>{s.access_code && (s.phone || s.parent_phone) && <button onClick={()=>shareAccessCode(s)} title="Kirim kode portal ke WA wali" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 flex items-center justify-center hover:text-success-600 hover:border-success-300 shadow-sm"><i className="ti ti-brand-whatsapp text-base" /></button>}<button onClick={()=>openEdit(s)} title="Edit" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 flex items-center justify-center hover:text-brand-600 hover:border-brand-300 shadow-sm"><i className="ti ti-pencil text-base" /></button><button onClick={()=>handleDelete(s.id)} title="Hapus" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-danger-500 flex items-center justify-center hover:bg-danger-50 shadow-sm"><i className="ti ti-trash text-base" /></button></div></td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Menampilkan <strong className="text-slate-800">{students.length}</strong> dari <strong className="text-slate-800">{totalCount}</strong> siswa · Hal {page}/{totalPages}</span>
          <div className="flex gap-1">
            <button disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-white hover:text-slate-800 disabled:opacity-50 disabled:cursor-not-allowed border border-transparent hover:border-slate-200"><i className="ti ti-chevron-left" /></button>
            <span className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700">{page}</span>
            <button disabled={page>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-white hover:text-slate-800 disabled:opacity-50 disabled:cursor-not-allowed border border-transparent hover:border-slate-200"><i className="ti ti-chevron-right" /></button>
          </div>
        </div>
      </div>
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in-up">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-white/20">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><h3 className="text-lg font-bold text-slate-800">{editingId ? "Edit Siswa" : "Tambah Siswa Baru"}</h3><button onClick={()=>{setIsModalOpen(false); resetForm();}} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400"><i className="ti ti-x text-xl" /></button></div>
            <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-6 overflow-y-auto">
                <FormField label="Nama Lengkap Siswa" required><input type="text" name="name" value={formData.name} onChange={handleInputChange} required className={inputClass} placeholder="Kevin Wijaya" /></FormField>
                <FormField label="Jenjang" required>
                  <select name="education_level" value={formData.education_level} onChange={(e) => handleLevelChange(e.target.value)} required className={inputClass}>
                    <option value="">— Pilih jenjang —</option>
                    {LEVELS.map((level) => <option key={level} value={level}>{LEVEL_LABEL[level]}</option>)}
                  </select>
                </FormField>
                <FormField label="Kelas">
                  <select
                    name="grade"
                    value={formData.grade}
                    onChange={handleInputChange}
                    disabled={gradeOptions.length === 0}
                    className={`${inputClass} ${gradeOptions.length === 0 ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <option value="">
                      {gradeOptions.length > 0
                        ? "— Pilih kelas —"
                        : formData.education_level
                          ? `${LEVEL_LABEL[formData.education_level as keyof typeof LEVEL_LABEL] ?? formData.education_level} tidak memakai kelas`
                          : "Pilih jenjang dulu"}
                    </option>
                    {gradeOptions.map((grade) => <option key={grade} value={grade}>Kelas {grade}</option>)}
                  </select>
                  {(formData.education_level === "TK" || formData.education_level === "UMUM") && (
                    <p className="text-[11px] text-slate-500">{formData.education_level === "TK" ? "TK tidak memakai kelas." : "Kursus umum tanpa kelas."}</p>
                  )}
                </FormField>
                <div className="md:col-span-2">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-800">Mata Pelajaran &amp; Tarif</h4>
                      <p className="text-xs text-slate-500">Satu siswa boleh mengambil beberapa mapel privat. Tarif per mapel boleh berbeda.</p>
                    </div>
                    <button type="button" onClick={addSubject} className="shrink-0 px-3 py-1.5 rounded-lg border border-brand-200 bg-brand-50 text-xs font-bold text-brand-700 hover:bg-brand-100 flex items-center gap-1">
                      <i className="ti ti-plus text-sm" />Tambah Mapel
                    </button>
                  </div>
                  <div className="space-y-3">
                    {subjects.map((row, index) => {
                      const plan = plans.find((p) => p.id === row.pricing_plan_id) || null;
                      const split = Boolean(plan && plan.group_billing === "SPLIT_EQUAL" && plan.applies_to !== "INDIVIDUAL");
                      return (
                        <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 grid grid-cols-1 md:grid-cols-[1fr_1fr_130px_36px] gap-2 items-end">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Mapel</label>
                            <input value={row.subject} onChange={(e) => updateSubject(index, { subject: e.target.value })} className={inputClass} placeholder="Matematika" />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Tarif</label>
                            <select value={row.pricing_plan_id} onChange={(e) => handleSubjectPlanChange(index, e.target.value)} className={inputClass}>
                              <option value="">— Manual —</option>
                              {plans.map((p) => (
                                <option key={p.id} value={p.id}>{p.name} · {formatRupiah(Number(p.amount))}/{p.billing_type === "MONTHLY" ? "bln" : "sesi"}</option>
                              ))}
                            </select>
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Nominal (Rp)</label>
                            <input type="number" min={0} value={row.fee_amount} onChange={(e) => updateSubject(index, { fee_amount: Number(e.target.value) })} className={inputClass} />
                          </div>
                          <button type="button" onClick={() => removeSubject(index)} disabled={subjects.length === 1} title="Hapus mapel" className="w-9 h-[42px] rounded-lg border border-slate-200 bg-white text-danger-500 flex items-center justify-center hover:bg-danger-50 disabled:opacity-40 disabled:cursor-not-allowed">
                            <i className="ti ti-trash text-base" />
                          </button>
                          <div className="md:col-span-4 flex flex-wrap items-end gap-2">
                            <div className="flex flex-col gap-1 flex-1 min-w-[160px]">
                              <label className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Cara bayar</label>
                              <select value={row.billing_timing} onChange={(e) => updateSubject(index, { billing_timing: e.target.value })} className={inputClass}>
                                <option value="ARREAR">Bayar di akhir (per bulan/sesi)</option>
                                <option value="PREPAID">Paket pertemuan (bayar di awal)</option>
                              </select>
                            </div>
                            {row.billing_timing === "PREPAID" && (
                              <div className="flex flex-col gap-1 w-[120px]">
                                <label className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Pertemuan</label>
                                <input type="number" min={1} max={60} value={row.package_sessions} onChange={(e) => updateSubject(index, { package_sessions: Number(e.target.value) })} className={inputClass} />
                              </div>
                            )}
                            {row.billing_timing === "PREPAID" && (
                              <p className="text-[11px] text-slate-500 pb-2.5">
                                Tagihan paket {formatRupiah((Number(row.fee_amount) || 0) * (Number(row.package_sessions) || 1))} terbit otomatis saat paket sebelumnya selesai &amp; lunas.
                              </p>
                            )}
                          </div>
                          {plan && (
                            <p className="md:col-span-4 flex items-center gap-1.5 text-[11px] text-slate-500">
                              <i className={`ti ${plan.billing_type === "MONTHLY" ? "ti-calendar-month" : "ti-repeat"}`} />
                              {split
                                ? `Patungan: ${formatRupiah(Number(plan.amount))} dibagi ${planMembers(plan)} anak = ${formatRupiah(Math.ceil(Number(plan.amount) / Math.max(planMembers(plan), 1)))}/anak`
                                : plan.billing_type === "MONTHLY"
                                  ? `Ditagih bulanan (flat)${plan.sessions_included ? ` — setara ${plan.sessions_included} sesi` : ""}`
                                  : `Ditagih per pertemuan${plan.sessions_included ? ` — acuan ${plan.sessions_included} sesi/bulan` : ""}`}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {(() => {
                    const summary = summarizeFeeLabel(subjects);
                    if (summary.monthlyTotal <= 0 && summary.perSessionCount === 0) return null;
                    return (
                      <p className="mt-3 text-xs font-semibold text-slate-600">
                        {summary.monthlyTotal > 0 && <>Total bulanan {formatRupiah(summary.monthlyTotal)}</>}
                        {summary.monthlyTotal > 0 && summary.perSessionCount > 0 && " · "}
                        {summary.perSessionCount > 0 && `${summary.perSessionCount} mapel ditagih per sesi`}
                      </p>
                    );
                  })()}
                  {plans.length === 0 && (
                    <Link href="/dashboard/pricing" className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-brand-600 hover:text-brand-700">
                      <i className="ti ti-tag text-base" /> Buat tarif dulu agar tidak mengetik nominal berulang
                    </Link>
                  )}
                </div>
                <div className="md:col-span-2">
                  <FormField label="Keluarga untuk tagihan gabungan"><select aria-label="Keluarga" value={formData.family_id} onChange={e=>setFormData({...formData,family_id:e.target.value})} className={inputClass}><option value="">Tagihan sendiri</option>{familyOptions.filter(f=>!f.family_id || f.family_id===f.id).map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select><p className="text-xs text-slate-500">Pilih siswa acuan yang sama untuk semua saudara, termasuk siswa acuan itu sendiri. Berlaku untuk tagihan bulanan baru.</p></FormField><FormField label="Tanggal Mulai Belajar"><input type="date" name="start_date" value={formData.start_date} onChange={handleInputChange} className={inputClass} /></FormField><FormField label="Potongan per Tagihan (Rp)">
                    <input type="number" name="discount_amount" value={formData.discount_amount} onChange={handleInputChange} min={0} className={inputClass} />
                  </FormField>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                    <i className="ti ti-discount-2" />
                    Isi 0 kalau tanpa potongan. Nilai ini dikurangkan dari setiap tagihan siswa (bulanan maupun per sesi).
                  </p>
                </div>
                <div className="md:col-span-2 mt-2 pt-2 border-t border-slate-100"><h4 className="text-sm font-bold text-slate-800 mb-4">Informasi Kontak Orang Tua/Wali</h4></div>
                <FormField label="Nama Orang Tua / Wali" required><input type="text" name="parent_name" value={formData.parent_name} onChange={handleInputChange} required className={inputClass} placeholder="Bp. Susanto" /></FormField>
                <FormField label="Email Wali (opsional)"><input type="email" name="parent_email" value={formData.parent_email} onChange={handleInputChange} className={inputClass} placeholder="susanto@example.com" /></FormField>
                <div className="md:col-span-2"><FormField label="No. HP / WA Wali"><input type="tel" name="phone" value={formData.phone} onChange={handleInputChange} className={`${inputClass} md:w-1/2`} placeholder="081234567890" /></FormField></div>
              </div>
              <div className="flex justify-end gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50 shrink-0">
                <button type="button" className="px-5 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-200/50" onClick={()=>{setIsModalOpen(false); resetForm();}}>Batal</button>
                <button type="submit" className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white hover:bg-brand-700 shadow-md flex items-center gap-2" disabled={isSubmitting}>{isSubmitting ? <><i className="ti ti-loader-2 animate-spin text-lg" /> Menyimpan...</> : <><i className="ti ti-device-floppy text-lg" /> {editingId ? "Update" : "Simpan"} Siswa</>}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
