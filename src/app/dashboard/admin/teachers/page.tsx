"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useFeedback } from "@/components/UiFeedback";
import { buildWaLink } from "@/lib/whatsapp";
import { getSubscriptionInfo, getQuotaInfo, GRACE_DAYS } from "@/lib/subscription";

const inputClass =
  "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400";

type PlanItem = { id: string; name: string; student_limit: number };
type TenantRow = {
  id: string;
  workspace_name: string;
  status: string;
  plan_id: string | null;
  trial_end: string | null;
  subscription_end: string | null;
  teacher_phone: string | null;
  extra_students: number | null;
  admin_note: string | null;
  created_at: string;
  plan: { name: string; student_limit: number } | null;
  profiles: { name: string | null; email: string | null; role: string }[] | null;
};

function toDateInputValue(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addMonthsToDateStr(baseIso: string | null, months: number) {
  const base = baseIso && new Date(baseIso).getTime() > Date.now() ? new Date(baseIso) : new Date();
  base.setMonth(base.getMonth() + months);
  // Pakai tanggal lokal (WIB), bukan toISOString() yang bisa mundur 1 hari sebelum 07:00 WIB.
  return toDateInputValue(base);
}

function buildFollowupWaLink(t: TenantRow) {
  const phone = t.teacher_phone?.trim();
  if (!phone) return null;
  const teacher = t.profiles?.find((p) => p.role === "TEACHER") || t.profiles?.[0];
  const name = teacher?.name || t.workspace_name || "Kak";
  const planName = t.plan?.name || "Pro";
  const { rawEnd, daysLeft, isExpired, isExpiringSoon } = getSubscriptionInfo(t);
  const endDateFormatted = rawEnd
    ? new Date(rawEnd).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    : "";

  let message = "";
  if (isExpired) {
    message = `Halo Kak ${name}, masa aktif LesKita untuk akun ${t.workspace_name} sudah berakhir dan sementara dalam mode baca saja. Kabari jika ingin aktifkan kembali paket ${planName} ya.`;
  } else if (isExpiringSoon) {
    message = `Halo Kak ${name}, masa aktif LesKita (${planName}) untuk akun ${t.workspace_name} akan berakhir pada ${endDateFormatted} (${daysLeft} hari lagi). Mau perpanjang untuk periode berikutnya?`;
  } else if (t.status === "TRIAL") {
    message = `Halo Kak ${name}, bagaimana pengalaman coba gratis LesKita untuk akun ${t.workspace_name}? Kabari jika ada kendala atau ingin lanjut ke paket Pro ya.`;
  } else {
    message = `Halo Kak ${name}, semoga jadwal les di ${t.workspace_name} lancar ya. Kabari jika butuh bantuan atau tambahan kuota siswa.`;
  }

  return buildWaLink(phone, message);
}

export default function AdminTeachers() {
  const { toast, confirm } = useFeedback();
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<TenantRow[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [studentUsage, setStudentUsage] = useState<Record<string, number>>({});

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<TenantRow | null>(null);
  const [editForm, setEditForm] = useState({
    plan_id: "",
    status: "",
    end_date: "",
    teacher_phone: "",
    extra_students: 0,
    admin_note: "",
  });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    workspaceName: "",
    teacherName: "",
    email: "",
    password: "",
    teacherPhone: "",
    planId: "",
    status: "TRIAL",
    durationMonths: 1,
    extraStudents: 0,
    adminNote: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("ALL");

  useEffect(() => {
    fetchTenants();
    fetchPlans();
  }, []);

  const fetchTenants = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("tenants")
        .select("*, profiles(name, email, role), plan:plan_id(name, student_limit)")
        .order("created_at", { ascending: false });

      if (error) throw error;
      if (data) {
        setTenants(data as unknown as TenantRow[]);
        await fetchStudentUsage((data as unknown as TenantRow[]).map((t) => t.id));
      }
    } catch (error: unknown) {
      console.error("Error fetching tenants:", error);
    } finally {
      setLoading(false);
    }
  };

  // Pemakaian kuota = SEMUA siswa (aktif maupun keluar), karena jatah tetap terpakai.
  const fetchStudentUsage = async (tenantIds: string[]) => {
    if (tenantIds.length === 0) return;
    const { data } = await supabase.from("students").select("tenant_id").in("tenant_id", tenantIds);
    const usage: Record<string, number> = {};
    (data as { tenant_id: string }[] | null)?.forEach((row) => {
      usage[row.tenant_id] = (usage[row.tenant_id] || 0) + 1;
    });
    setStudentUsage(usage);
  };

  const fetchPlans = async () => {
    const { data } = await supabase
      .from("plans")
      .select("id, name, student_limit")
      .order("monthly_price", { ascending: true });
    if (data) setPlans(data as PlanItem[]);
  };

  const openEditModal = (tenant: TenantRow) => {
    setSelectedTenant(tenant);
    const { rawEnd } = getSubscriptionInfo(tenant);
    setEditForm({
      plan_id: tenant.plan_id || "",
      status: tenant.status,
      end_date: rawEnd ? rawEnd.slice(0, 10) : "",
      teacher_phone: tenant.teacher_phone || "",
      extra_students: Number(tenant.extra_students) || 0,
      admin_note: tenant.admin_note || "",
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sesi login tidak ditemukan.");
      const res = await fetch("/api/admin/tenants", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          tenantId: selectedTenant.id,
          planId: editForm.plan_id === "" ? null : editForm.plan_id,
          status: editForm.status,
          endDate: editForm.end_date || null,
          teacherPhone: editForm.teacher_phone,
          extraStudents: Number(editForm.extra_students) || 0,
          adminNote: editForm.admin_note,
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.message || "Gagal memperbarui akun.");

      setIsEditModalOpen(false);
      toast("Langganan dan akun guru diperbarui.", "success");
      fetchTenants();
    } catch (error: unknown) {
      toast("Gagal memperbarui akun: " + (error as Error).message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTenant = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Hapus Akun Guru",
      message: `Apakah Anda yakin ingin menghapus akun "${name}" beserta seluruh data siswanya secara permanen?`,
      confirmLabel: "Ya, Hapus Permanen",
      danger: true,
    });
    if (!ok) return;

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sesi login tidak ditemukan.");
      const res = await fetch("/api/admin/tenants", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ tenantId: id }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.message || "Gagal menghapus akun.");
      toast(result.message, "success");
      fetchTenants();
    } catch (error: unknown) {
      toast("Gagal menghapus akun: " + (error as Error).message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sesi login tidak ditemukan.");
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          workspaceName: addForm.workspaceName,
          teacherName: addForm.teacherName,
          email: addForm.email,
          password: addForm.password || undefined,
          teacherPhone: addForm.teacherPhone || undefined,
          planId: addForm.planId === "" ? null : addForm.planId,
          status: addForm.status,
          durationMonths: addForm.status === "ACTIVE" ? Number(addForm.durationMonths) : undefined,
          extraStudents: Number(addForm.extraStudents) || 0,
          adminNote: addForm.adminNote || undefined,
        }),
      });
      const result = await res.json();

      if (!res.ok || !result.success) throw new Error(result.message || "Gagal menambah guru.");

      toast(result.message, "success");
      setIsAddModalOpen(false);
      setAddForm({
        workspaceName: "",
        teacherName: "",
        email: "",
        password: "",
        teacherPhone: "",
        planId: "",
        status: "TRIAL",
        durationMonths: 1,
        extraStudents: 0,
        adminNote: "",
      });
      fetchTenants();
    } catch (error: unknown) {
      toast("Gagal menambah guru: " + (error as Error).message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const expiringCount = tenants.filter((t) => getSubscriptionInfo(t).isExpiringSoon).length;
  const expiredCount = tenants.filter((t) => getSubscriptionInfo(t).isExpired).length;

  const filteredTenants = tenants
    .filter((t) => {
      if (filterStatus === "ALL") return true;
      if (filterStatus === "EXPIRING") return getSubscriptionInfo(t).isExpiringSoon;
      if (filterStatus === "EXPIRED") return getSubscriptionInfo(t).isExpired;
      return t.status === filterStatus;
    })
    .filter(
      (t) =>
        t.workspace_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.profiles?.some(
          (p) =>
            p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            p.email?.toLowerCase().includes(searchTerm.toLowerCase())
        )
    );

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Manajemen Guru</h1>
          <p className="text-sm text-slate-600 mt-1">
            Kelola akun guru, masa aktif langganan, kuota siswa, dan follow-up WhatsApp.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative w-full sm:w-64">
            <i className="ti ti-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama atau email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400"
            />
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="w-full sm:w-auto px-5 py-2.5 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white rounded-xl text-sm font-semibold shadow-md shadow-brand-500/20 transition-all flex items-center justify-center gap-2"
          >
            <i className="ti ti-user-plus text-lg" />
            Tambah Guru
          </button>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex gap-2 flex-wrap">
        {[
          { id: "ALL", label: `Semua (${tenants.length})` },
          { id: "ACTIVE", label: `Aktif (${tenants.filter((t) => t.status === "ACTIVE").length})` },
          { id: "EXPIRING", label: `Segera Habis (${expiringCount})` },
          { id: "TRIAL", label: `Trial (${tenants.filter((t) => t.status === "TRIAL").length})` },
          { id: "EXPIRED", label: `Expired (${expiredCount})` },
        ].map((filter) => (
          <button
            key={filter.id}
            onClick={() => setFilterStatus(filter.id)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              filterStatus === filter.id
                ? "bg-brand-500 text-white shadow-sm"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3 bg-white rounded-3xl border border-slate-100 shadow-sm">
          <i className="ti ti-loader-2 text-4xl animate-spin text-brand-500" />
          <p className="text-sm font-medium text-slate-600">Memuat data guru...</p>
        </div>
      ) : filteredTenants.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3 bg-white rounded-3xl border border-slate-100 shadow-sm text-center">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-2 border border-slate-100">
            <i className="ti ti-search text-3xl text-slate-300" />
          </div>
          <h3 className="text-lg font-bold text-slate-700">Tidak ada hasil</h3>
          <p className="text-slate-600 text-sm max-w-[260px]">
            Tidak ada guru yang cocok dengan filter atau pencarian.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTenants.map((tenant) => {
            const teacherProfile =
              tenant.profiles?.find((p) => p.role === "TEACHER") || tenant.profiles?.[0];
            const teacherName = teacherProfile?.name || "Belum diisi";
            const { rawEnd, daysLeft, isExpired, isExpiringSoon, quotaLimit } = getSubscriptionInfo(tenant);
            const waUrl = buildFollowupWaLink(tenant);
            const extra = Number(tenant.extra_students) || 0;
            const quota = getQuotaInfo(studentUsage[tenant.id] || 0, quotaLimit);

            const badgeClass = isExpired
              ? "bg-danger-50 text-danger-700"
              : isExpiringSoon
                ? "bg-warning-50 text-warning-700"
                : tenant.status === "ACTIVE"
                  ? "bg-success-50 text-success-700"
                  : "bg-warning-50 text-warning-700";

            const badgeLabel = isExpired
              ? "Expired"
              : daysLeft !== null && daysLeft < 0
                ? `Tenggang ${GRACE_DAYS + daysLeft}h`
                : isExpiringSoon
                  ? `Habis ${daysLeft}h lagi`
                  : tenant.status === "ACTIVE"
                    ? "Aktif"
                    : "Trial";

            return (
              <div
                key={tenant.id}
                className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:border-brand-200 transition-all flex flex-col overflow-hidden group"
              >
                <div className="p-5 flex flex-col gap-3.5 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-lg shadow-inner">
                      {teacherName.charAt(0).toUpperCase()}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>

                  <div>
                    <div className="text-base font-bold text-slate-800 line-clamp-1" title={teacherName}>
                      {teacherName}
                    </div>
                    <div className="text-xs font-medium text-slate-600 truncate" title={teacherProfile?.email ?? ""}>
                      {teacherProfile?.email || "-"}
                    </div>
                    {tenant.teacher_phone && (
                      <div className="text-xs font-medium text-slate-600 mt-0.5 flex items-center gap-1">
                        <i className="ti ti-brand-whatsapp text-brand-600" />
                        {tenant.teacher_phone}
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-100/80 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-800 truncate">{tenant.workspace_name}</span>
                      <span className="text-xs font-bold text-brand-700 shrink-0">
                        {tenant.plan?.name || "Coba Gratis"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Kuota: <strong className="text-slate-800">{quota.limit} siswa</strong>
                      {extra > 0 && <span className="text-brand-700"> (+{extra} blok)</span>}
                      <span className={quota.isFull ? "text-danger-700 font-semibold" : quota.isNearlyFull ? "text-warning-700 font-semibold" : ""}>
                        {" "}· terpakai {quota.used}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Masa aktif:{" "}
                      {rawEnd ? (
                        <strong className={isExpired ? "text-danger-700" : isExpiringSoon ? "text-warning-700" : "text-slate-800"}>
                          s.d. {new Date(rawEnd).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                          {daysLeft !== null && daysLeft >= 0 ? ` (${daysLeft} hari)` : ""}
                        </strong>
                      ) : (
                        <span className="text-slate-500">Belum diatur</span>
                      )}
                    </div>
                    {tenant.admin_note && (
                      <div className="text-xs text-slate-600 pt-1 border-t border-slate-200/70 truncate" title={tenant.admin_note}>
                        Catatan: {tenant.admin_note}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between gap-2">
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
                    >
                      <i className="ti ti-brand-whatsapp text-sm" />
                      Follow-up WA
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditModal(tenant)}
                      className="text-xs font-medium text-slate-600 hover:text-brand-700"
                    >
                      + Isi No. WA
                    </button>
                  )}

                  <div className="flex gap-2">
                    <button
                      title="Edit"
                      onClick={() => openEditModal(tenant)}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 flex items-center justify-center hover:border-brand-300 hover:text-brand-600 shadow-sm transition-colors"
                    >
                      <i className="ti ti-pencil text-[16px]" />
                    </button>
                    <button
                      title="Hapus"
                      onClick={() => handleDeleteTenant(tenant.id, tenant.workspace_name)}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-danger-500 flex items-center justify-center hover:bg-danger-50 hover:border-danger-200 shadow-sm transition-colors"
                    >
                      <i className="ti ti-trash text-[16px]" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {isEditModalOpen && selectedTenant && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in-up">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden border border-white/20">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">Kelola Langganan Guru</h3>
              <button
                className="text-slate-400 hover:text-slate-700 transition-colors w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100"
                onClick={() => setIsEditModalOpen(false)}
              >
                <i className="ti ti-x text-xl" />
              </button>
            </div>

            <form onSubmit={handleUpdateTenant} className="flex flex-col min-h-0">
              <div className="p-6 flex flex-col gap-4 overflow-y-auto">
                <div className="p-4 bg-brand-50 border border-brand-100 rounded-xl">
                  <div className="text-base font-bold text-brand-900">{selectedTenant.workspace_name}</div>
                  <div className="text-sm font-medium text-brand-700/80 mt-0.5">
                    Guru: {selectedTenant.profiles?.find((p) => p.role === "TEACHER")?.name || "-"}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">Status Akun</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      className={inputClass}
                    >
                      <option value="TRIAL">Trial</option>
                      <option value="ACTIVE">Active (Berlangganan)</option>
                      <option value="SUSPENDED">Suspended (Baca saja)</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">Paket</label>
                    <select
                      value={editForm.plan_id}
                      onChange={(e) => setEditForm({ ...editForm, plan_id: e.target.value })}
                      className={inputClass}
                    >
                      <option value="">-- Tanpa Paket --</option>
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.student_limit} siswa)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-sm font-semibold text-slate-700">
                    {editForm.status === "TRIAL" ? "Tanggal Berakhir Trial" : "Tanggal Berakhir Langganan"}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 3, 6, 12].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setEditForm({
                            ...editForm,
                            status: "ACTIVE",
                            end_date: addMonthsToDateStr(editForm.end_date ? `${editForm.end_date}T00:00:00` : null, m),
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-brand-200 bg-brand-50 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                      >
                        +{m} bln
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setEditForm({ ...editForm, end_date: "" })}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Kosongkan
                    </button>
                  </div>
                  <input
                    type="date"
                    value={editForm.end_date}
                    onChange={(e) => setEditForm({ ...editForm, end_date: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">Tambahan Kuota</label>
                    <select
                      value={editForm.extra_students}
                      onChange={(e) => setEditForm({ ...editForm, extra_students: Number(e.target.value) })}
                      className={inputClass}
                    >
                      {[0, 10, 20, 30, 50, 70].map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? "Tidak ada (+0)" : `+${n} siswa`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">No. WhatsApp Guru</label>
                    <input
                      type="text"
                      placeholder="0812xxxx"
                      value={editForm.teacher_phone}
                      onChange={(e) => setEditForm({ ...editForm, teacher_phone: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Catatan Admin</label>
                  <input
                    type="text"
                    placeholder="Misal: Transfer BCA 3 bln"
                    value={editForm.admin_note}
                    onChange={(e) => setEditForm({ ...editForm, admin_note: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50 shrink-0">
                <button
                  type="button"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-200/50 transition-colors"
                  onClick={() => setIsEditModalOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white hover:bg-brand-700 shadow-md shadow-brand-500/20 transition-all disabled:opacity-60"
                >
                  {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in-up">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden border border-white/20">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">Tambah Guru Baru</h3>
              <button
                className="text-slate-400 hover:text-slate-700 transition-colors w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100"
                onClick={() => setIsAddModalOpen(false)}
              >
                <i className="ti ti-x text-xl" />
              </button>
            </div>

            <form onSubmit={handleAddTenant} className="flex flex-col min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-6 overflow-y-auto">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Nama Lengkap Guru *</label>
                  <input
                    type="text"
                    required
                    placeholder="Misal: Budi Santoso"
                    value={addForm.teacherName}
                    onChange={(e) => setAddForm({ ...addForm, teacherName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Nama Akun / Tempat Les *</label>
                  <input
                    type="text"
                    required
                    placeholder="Misal: Les Privat Budi"
                    value={addForm.workspaceName}
                    onChange={(e) => setAddForm({ ...addForm, workspaceName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Alamat Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="guru@email.com"
                    value={addForm.email}
                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">No. WhatsApp Guru</label>
                  <input
                    type="text"
                    placeholder="0812xxxx"
                    value={addForm.teacherPhone}
                    onChange={(e) => setAddForm({ ...addForm, teacherPhone: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Password (Opsional)</label>
                  <input
                    type="text"
                    placeholder="Default: Password123!"
                    value={addForm.password}
                    onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Paket Langganan</label>
                  <select
                    value={addForm.planId}
                    onChange={(e) => setAddForm({ ...addForm, planId: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">-- Tanpa Paket --</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.student_limit} siswa)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Status Awal</label>
                  <select
                    value={addForm.status}
                    onChange={(e) => setAddForm({ ...addForm, status: e.target.value })}
                    className={inputClass}
                  >
                    <option value="TRIAL">Trial</option>
                    <option value="ACTIVE">Active (Berlangganan)</option>
                  </select>
                </div>
                {addForm.status === "ACTIVE" ? (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">Durasi Langganan</label>
                    <select
                      value={addForm.durationMonths}
                      onChange={(e) => setAddForm({ ...addForm, durationMonths: Number(e.target.value) })}
                      className={inputClass}
                    >
                      <option value={1}>1 Bulan</option>
                      <option value={3}>3 Bulan</option>
                      <option value={6}>6 Bulan</option>
                      <option value={12}>12 Bulan</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">Tambahan Kuota</label>
                    <select
                      value={addForm.extraStudents}
                      onChange={(e) => setAddForm({ ...addForm, extraStudents: Number(e.target.value) })}
                      className={inputClass}
                    >
                      {[0, 10, 20, 30, 50].map((n) => (
                        <option key={n} value={n}>
                          {n === 0 ? "Tidak ada (+0)" : `+${n} siswa`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Catatan Admin (Opsional)</label>
                  <input
                    type="text"
                    placeholder="Misal: Bayar 3 bln via QRIS"
                    value={addForm.adminNote}
                    onChange={(e) => setAddForm({ ...addForm, adminNote: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50 shrink-0">
                <button
                  type="button"
                  className="px-5 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-200/50 transition-colors"
                  disabled={isSubmitting}
                  onClick={() => setIsAddModalOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white hover:bg-brand-700 shadow-md shadow-brand-500/20 transition-all flex items-center gap-2"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <i className="ti ti-loader-2 animate-spin text-lg" /> Memproses...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-user-plus text-lg" /> Daftarkan Guru
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
