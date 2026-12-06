"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import dayjs from "dayjs";
import "dayjs/locale/id";
import { formatRupiah } from "@/lib/format";
import { formatJenjang } from "@/lib/students";
import { buildAccessCodeMessage, buildWaLink } from "@/lib/whatsapp";
import { useFeedback } from "@/components/UiFeedback";

export const runtime = "edge";

dayjs.locale("id");

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const STATUS_LABEL: Record<string, string> = { PRESENT: "Hadir", ABSENT_BILLABLE: "Absen (tagih)", ABSENT_FREE: "Absen (gratis)" };

type StudentRow = {
  id: string;
  name: string;
  nickname: string | null;
  education_level: string | null;
  grade: string | null;
  parent_name: string;
  parent_phone: string | null;
  status: string;
  subject: string;
  fee_type: string;
  fee_amount: number;
  discount_amount: number | null;
  start_date: string | null;
  access_code: string | null;
};
type Enrollment = { subject: string; fee_type: string; fee_amount: number };
type Membership = { class_id: string; fee_type: string; fee_amount: number; classes: { name: string; subject: string; default_fee_amount: number | null; status: string } | null };
type Rule = { id: string; subject: string; day_of_week: number; start_time: string; duration_minutes: number; location: string | null; class_id: string | null; classes: { name: string } | null };
type SessionRow = { id: string; start_at: string; subject: string; status: string; material: string | null; class_id: string | null; student_id: string | null; classes: { name: string } | null };
type AttRow = { id: string; session_id: string; status: string; unit_price: number; charge_amount: number; fee_id: string | null; sessions: { id: string; start_at: string; subject: string; material: string | null; class_id: string | null } | null };
type FeeRow = { id: string; period: string; amount: number; status: string; due_date: string; invoice_no: string | null; description: string };

export default function StudentCardPage() {
  const params = useParams();
  const { toast } = useFeedback();
  const studentId = Array.isArray(params?.id) ? params.id[0] : String(params?.id ?? "");
  const [student, setStudent] = useState<StudentRow | null>(null);
  const [subjects, setSubjects] = useState<Enrollment[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [attendance, setAttendance] = useState<AttRow[]>([]);
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [period, setPeriod] = useState(dayjs().format("YYYY-MM"));
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const fetchData = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setNotFound(false);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase.from("profiles").select("tenant_id").eq("id", session.user.id).single() as { data: { tenant_id: string } | null };
    if (!profile) return;

    const { data: studentRow } = await supabase
      .from("students")
      .select("*")
      .eq("tenant_id", profile.tenant_id)
      .eq("id", studentId)
      .maybeSingle() as { data: StudentRow | null };
    if (!studentRow) { setStudent(null); setNotFound(true); setLoading(false); return; }
    setStudent(studentRow);

    const { data: subjectRows } = await supabase
      .from("student_subjects")
      .select("subject, fee_type, fee_amount")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId)
      .eq("status", "ACTIVE") as { data: Enrollment[] | null };
    setSubjects(subjectRows ?? []);

    const { data: membershipRows } = await supabase
      .from("class_members")
      .select("class_id, fee_type, fee_amount, classes(name, subject, default_fee_amount, status)")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId)
      .eq("status", "ACTIVE") as { data: Membership[] | null };
    const activeMemberships = (membershipRows ?? []).filter((m) => m.classes?.status === "ACTIVE");
    setMemberships(activeMemberships);
    const classIds = activeMemberships.map((m) => m.class_id);

    const { data: studentRules } = await supabase
      .from("schedule_rules")
      .select("id, subject, day_of_week, start_time, duration_minutes, location, class_id, classes(name)")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId)
      .eq("active", true) as { data: Rule[] | null };
    const classRules = classIds.length
      ? await supabase
        .from("schedule_rules")
        .select("id, subject, day_of_week, start_time, duration_minutes, location, class_id, classes(name)")
        .eq("tenant_id", profile.tenant_id)
        .in("class_id", classIds)
        .eq("active", true) as { data: Rule[] | null }
      : { data: [] as Rule[] | null };
    setRules([...(studentRules ?? []), ...(classRules.data ?? [])]);

    const monthStart = dayjs(`${period}-01`).startOf("month");
    const startIso = monthStart.toISOString();
    const endIso = monthStart.add(1, "month").toISOString();

    const { data: studentSessions } = await supabase
      .from("sessions")
      .select("id, start_at, subject, status, material, class_id, student_id, classes(name)")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId)
      .gte("start_at", startIso)
      .lt("start_at", endIso) as { data: SessionRow[] | null };
    const classSessions = classIds.length
      ? await supabase
        .from("sessions")
        .select("id, start_at, subject, status, material, class_id, student_id, classes(name)")
        .eq("tenant_id", profile.tenant_id)
        .in("class_id", classIds)
        .gte("start_at", startIso)
        .lt("start_at", endIso) as { data: SessionRow[] | null }
      : { data: [] as SessionRow[] | null };
    const allSessions = [...(studentSessions ?? []), ...(classSessions.data ?? [])]
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
    setSessions(allSessions);

    const { data: attRows } = await supabase
      .from("attendance")
      .select("id, session_id, status, unit_price, charge_amount, fee_id, sessions!inner(id, start_at, subject, material, class_id)")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId)
      .gte("sessions.start_at", startIso)
      .lt("sessions.start_at", endIso) as { data: AttRow[] | null };
    setAttendance(attRows ?? []);

    const { data: directFees } = await supabase
      .from("fees")
      .select("id, period, amount, status, due_date, invoice_no, description")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId)
      .eq("period", period) as { data: FeeRow[] | null };
    const { data: links, error: linkError } = await supabase
      .from("fee_student_link")
      .select("fee_id")
      .eq("tenant_id", profile.tenant_id)
      .eq("student_id", studentId) as { data: { fee_id: string }[] | null; error: { message: string } | null };
    let linkedFees: FeeRow[] = [];
    const linkedIds = Array.from(new Set((links ?? []).map((row) => row.fee_id)));
    if (!linkError && linkedIds.length) {
      const { data } = await supabase
        .from("fees")
        .select("id, period, amount, status, due_date, invoice_no, description")
        .eq("tenant_id", profile.tenant_id)
        .in("id", linkedIds)
        .eq("period", period) as { data: FeeRow[] | null };
      linkedFees = data ?? [];
    }
    const feeMap = new Map<string, FeeRow>();
    for (const fee of [...(directFees ?? []), ...linkedFees]) feeMap.set(fee.id, fee);
    setFees(Array.from(feeMap.values()));

    setLoading(false);
  }, [studentId, period]);
  useEffect(() => { fetchData(); }, [fetchData]);

  const copyAccessCode = async () => {
    if (!student?.access_code) return;
    try {
      await navigator.clipboard.writeText(student.access_code);
      toast("Kode portal disalin.", "success");
    } catch {
      toast(`Gagal menyalin. Salin manual: ${student.access_code}`, "error");
    }
  };
  const shareAccessCode = () => {
    if (!student?.access_code || !student.parent_phone) return;
    const message = buildAccessCodeMessage({
      student: student.name,
      parent: student.parent_name,
      code: student.access_code,
      portalUrl: `${window.location.origin}/ortu`,
    });
    window.open(buildWaLink(student.parent_phone, message), "_blank", "noopener,noreferrer");
  };

  const summary = useMemo(() => {
    const monthlySubjects = subjects.filter((s) => s.fee_type !== "PER_SESSION");
    const perSessionSubjects = subjects.filter((s) => s.fee_type === "PER_SESSION");
    const monthlyClasses = memberships.filter((m) => m.fee_type !== "PER_SESSION");
    const perSessionClasses = memberships.filter((m) => m.fee_type === "PER_SESSION");
    const monthlyTotal = monthlySubjects.reduce((sum, s) => sum + (Number(s.fee_amount) || 0), 0)
      + monthlyClasses.reduce((sum, m) => sum + (Number(m.fee_amount) || Number(m.classes?.default_fee_amount) || 0), 0);
    const scheduled = sessions.filter((s) => s.status !== "CANCELLED").length;
    const present = attendance.filter((a) => a.status === "PRESENT").length;
    const absent = attendance.filter((a) => a.status.startsWith("ABSENT")).length;
    const done = attendance.length;
    const upcoming = sessions.filter((s) => s.status === "SCHEDULED" && dayjs(s.start_at).isAfter(dayjs())).length;
    const billed = fees.filter((f) => f.status !== "CANCELLED");
    const invoiceTotal = billed.reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
    const unpaid = billed.some((f) => f.status === "UNPAID");
    return { monthlySubjects, perSessionSubjects, monthlyClasses, perSessionClasses, monthlyTotal, scheduled, present, absent, done, upcoming, invoiceTotal, unpaid, billed };
  }, [subjects, memberships, sessions, attendance, fees]);

  const history = useMemo(() =>
    [...attendance].sort((a, b) => (b.sessions?.start_at ?? "").localeCompare(a.sessions?.start_at ?? "")),
  [attendance]);

  const sessionName = (sessionId: string) => {
    const att = attendance.find((a) => a.session_id === sessionId);
    const session = sessions.find((s) => s.id === sessionId) ?? null;
    return session?.classes?.name ?? session?.subject ?? att?.sessions?.subject ?? "-";
  };

  if (loading) {
    return <div className="space-y-4 animate-pulse"><div className="h-28 bg-white rounded-3xl border border-slate-100" /><div className="h-64 bg-white rounded-3xl border border-slate-100" /></div>;
  }
  if (notFound || !student) {
    return (
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm py-20 text-center">
        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-user-off text-3xl text-slate-300" /></div>
        <p className="text-sm text-slate-500">Siswa tidak ditemukan.</p>
        <Link href="/dashboard/students" className="inline-block mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Kembali ke Data Siswa</Link>
      </div>
    );
  }

  const monthLabel = dayjs(`${period}-01`).format("MMMM YYYY");

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-xl">{student.name.charAt(0).toUpperCase()}</div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{student.name}</h1>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${student.status === "ACTIVE" ? "bg-success-50 text-success-700" : "bg-slate-100 text-slate-600"}`}>{student.status === "ACTIVE" ? "Aktif" : "Nonaktif"}</span>
              </div>
              <p className="text-sm text-slate-500 mt-1">{formatJenjang(student.education_level, student.grade)} · Wali: {student.parent_name}{student.parent_phone ? ` · ${student.parent_phone}` : ""}</p>
              {student.access_code && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Kode Portal</span>
                  <button type="button" onClick={copyAccessCode} title="Salin kode portal" className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-lg transition-colors">{student.access_code}<i className="ti ti-copy text-xs" /></button>
                  {student.parent_phone && (
                    <button type="button" onClick={shareAccessCode} className="inline-flex items-center gap-1.5 text-[11px] font-bold text-success-700 bg-success-50 border border-success-200 hover:bg-success-100 px-2.5 py-1 rounded-lg transition-colors"><i className="ti ti-brand-whatsapp" />Kirim ke WA</button>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/schedule?tab=tetap`} className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"><i className="ti ti-calendar-plus" />Atur Jadwal</Link>
            <Link href="/dashboard/attendance" className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"><i className="ti ti-clipboard-check" />Absensi</Link>
            <Link href="/dashboard/fees" className="px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 flex items-center gap-1.5"><i className="ti ti-file-invoice" />Lihat Tagihan</Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
            <h2 className="text-base font-bold text-slate-800 mb-4">Les yang diikuti</h2>
            <div className="space-y-2">
              {summary.monthlySubjects.length === 0 && summary.perSessionSubjects.length === 0 && summary.monthlyClasses.length === 0 && summary.perSessionClasses.length === 0 && (
                <p className="text-sm text-slate-500">Belum ada mapel terdaftar.</p>
              )}
              {summary.monthlySubjects.map((s) => (
                <div key={`m-${s.subject}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-3"><span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Privat</span><span className="text-sm font-semibold text-slate-800">{s.subject}</span></div>
                  <span className="text-sm font-semibold text-slate-800">{formatRupiah(Number(s.fee_amount) || 0)}<span className="text-[11px] font-medium text-slate-500"> /bulan</span></span>
                </div>
              ))}
              {summary.perSessionSubjects.map((s) => (
                <div key={`ps-${s.subject}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-4 py-3">
                  <div className="flex items-center gap-3"><span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Privat</span><span className="text-sm font-semibold text-slate-800">{s.subject}</span></div>
                  <span className="text-sm font-semibold text-slate-800">{formatRupiah(Number(s.fee_amount) || 0)}<span className="text-[11px] font-medium text-slate-500"> /pertemuan</span></span>
                </div>
              ))}
              {summary.monthlyClasses.map((m) => (
                <div key={`mc-${m.class_id}`} className="flex items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/40 px-4 py-3">
                  <div className="flex items-center gap-3"><span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">Kelas</span><Link prefetch={false} href={`/dashboard/classes/${m.class_id}`} className="text-sm font-semibold text-slate-800 hover:text-brand-700">{m.classes?.name ?? "Kelas"}</Link></div>
                  <span className="text-sm font-semibold text-slate-800">{formatRupiah(Number(m.fee_amount) || Number(m.classes?.default_fee_amount) || 0)}<span className="text-[11px] font-medium text-slate-500"> /bulan</span></span>
                </div>
              ))}
              {summary.perSessionClasses.map((m) => (
                <div key={`pc-${m.class_id}`} className="flex items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/40 px-4 py-3">
                  <div className="flex items-center gap-3"><span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-100 text-brand-700">Kelas</span><Link prefetch={false} href={`/dashboard/classes/${m.class_id}`} className="text-sm font-semibold text-slate-800 hover:text-brand-700">{m.classes?.name ?? "Kelas"}</Link></div>
                  <span className="text-sm font-semibold text-slate-800">{formatRupiah(Number(m.fee_amount) || Number(m.classes?.default_fee_amount) || 0)}<span className="text-[11px] font-medium text-slate-500"> /pertemuan</span></span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-slate-800">Jadwal tetap</h2>
              <Link href="/dashboard/schedule?tab=tetap" className="text-xs font-semibold text-brand-700 hover:underline">Ubah</Link>
            </div>
            {rules.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada jadwal tetap. Tambahkan lewat menu Jadwal.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[...rules].sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time)).map((rule) => {
                  const start = dayjs(`2000-01-01T${rule.start_time}`);
                  return (
                    <div key={rule.id} className="rounded-xl border border-slate-100 px-4 py-3">
                      <div className="text-sm font-semibold text-slate-800">{DAYS[rule.day_of_week]} · {rule.start_time}–{start.add(rule.duration_minutes, "minute").format("HH:mm")}</div>
                      <div className="text-[11px] text-slate-500">{rule.classes?.name ?? rule.subject}{rule.location ? ` · ${rule.location}` : ""}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">Riwayat pertemuan</h2>
                <p className="text-xs text-slate-500">{monthLabel}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setPeriod(dayjs(`${period}-01`).subtract(1, "month").format("YYYY-MM"))} className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"><i className="ti ti-chevron-left" /></button>
                <button onClick={() => setPeriod(dayjs(`${period}-01`).add(1, "month").format("YYYY-MM"))} className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"><i className="ti ti-chevron-right" /></button>
              </div>
            </div>
            {history.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-500">Belum ada pertemuan tercatat bulan ini.</p>
                <Link href="/dashboard/attendance" className="inline-block mt-3 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">Tandai kehadiran</Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {history.map((att) => {
                  const session = att.sessions;
                  return (
                    <div key={att.id} className="px-6 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800">
                          {session ? `${dayjs(session.start_at).format("ddd, D MMM · HH:mm")} · ${sessionName(att.session_id)}` : "Pertemuan"}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{session?.material || "Materi belum diisi"}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className={`text-[11px] font-bold px-2 py-1 rounded-full ${att.status === "PRESENT" ? "bg-success-50 text-success-700" : "bg-warning-50 text-warning-700"}`}>{STATUS_LABEL[att.status] ?? att.status}</span>
                        {Number(att.charge_amount) > 0 && <div className="text-[11px] font-semibold text-slate-600 mt-1">{formatRupiah(Number(att.charge_amount))}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-bold text-slate-800">Ringkasan</h2>
              <span className="text-[11px] font-semibold text-slate-500">{monthLabel}</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Terjadwal", value: summary.scheduled, icon: "ti-calendar", tone: "text-brand-700 bg-brand-50" },
                { label: "Sudah les", value: summary.done, icon: "ti-clipboard-check", tone: "text-slate-700 bg-slate-100" },
                { label: "Hadir", value: summary.present, icon: "ti-check", tone: "text-success-700 bg-success-50" },
                { label: "Absen", value: summary.absent, icon: "ti-x", tone: "text-warning-700 bg-warning-50" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-100 p-3">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${stat.tone}`}><i className={`ti ${stat.icon}`} /></div>
                  <div className="mt-2 text-xl font-bold text-slate-900">{stat.value}</div>
                  <div className="text-[11px] font-medium text-slate-500">{stat.label}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Tagihan bulan ini</div>
              <div className="mt-1 text-lg font-bold text-slate-900">{formatRupiah(summary.invoiceTotal)}</div>
              <div className="text-[11px] text-slate-500">
                {summary.billed.length === 0
                  ? "Belum dibuat"
                  : summary.unpaid ? "Belum lunas" : "Lunas"}
                {summary.monthlyTotal > 0 && ` · langganan ${formatRupiah(summary.monthlyTotal)}/bulan`}
              </div>
            </div>
            {summary.upcoming > 0 && (
              <p className="mt-3 text-[11px] text-slate-500">{summary.upcoming} pertemuan akan datang bulan ini.</p>
            )}
          </div>

          {fees.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
              <h2 className="text-base font-bold text-slate-800 mb-3">Tagihan</h2>
              <div className="space-y-2">
                {fees.map((fee) => (
                  <div key={fee.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-700 truncate">{fee.invoice_no ?? fee.description}</div>
                      <div className="text-[10px] text-slate-500">Jatuh tempo {dayjs(fee.due_date).format("D MMM YYYY")}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-slate-800">{formatRupiah(Number(fee.amount) || 0)}</div>
                      <div className={`text-[10px] font-bold ${fee.status === "PAID" ? "text-success-700" : "text-warning-700"}`}>{fee.status === "PAID" ? "Lunas" : "Belum bayar"}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
