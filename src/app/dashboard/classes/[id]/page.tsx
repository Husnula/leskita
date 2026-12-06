"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import dayjs from "dayjs";
import "dayjs/locale/id";
import { formatRupiah } from "@/lib/format";
import { sessionStatusLabel } from "@/lib/schedule";

export const runtime = "edge";

dayjs.locale("id");

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

type ClassRow = {
  id: string;
  name: string;
  class_type: string;
  subject: string;
  location: string | null;
  status: string;
  duration_minutes: number;
  default_fee_type: string;
  default_fee_amount: number;
};
type Member = { id: string; student_id: string; fee_type: string; fee_amount: number; students: { name: string; status: string } | null };
type Rule = { id: string; subject: string; day_of_week: number; start_time: string; duration_minutes: number; location: string | null };
type SessionRow = { id: string; start_at: string; subject: string; status: string; material: string | null };
type AttRow = { session_id: string; student_id: string; status: string };

export default function ClassCardPage() {
  const params = useParams();
  const classId = Array.isArray(params?.id) ? params.id[0] : String(params?.id ?? "");
  const [cls, setCls] = useState<ClassRow | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [attendance, setAttendance] = useState<AttRow[]>([]);
  const [period, setPeriod] = useState(dayjs().format("YYYY-MM"));
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const fetchData = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    setNotFound(false);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase.from("profiles").select("tenant_id").eq("id", session.user.id).single() as { data: { tenant_id: string } | null };
    if (!profile) return;

    const { data: classRow } = await supabase
      .from("classes")
      .select("id, name, class_type, subject, location, status, duration_minutes, default_fee_type, default_fee_amount")
      .eq("tenant_id", profile.tenant_id)
      .eq("id", classId)
      .maybeSingle() as { data: ClassRow | null };
    if (!classRow) { setCls(null); setNotFound(true); setLoading(false); return; }
    setCls(classRow);

    const { data: memberRows } = await supabase
      .from("class_members")
      .select("id, student_id, fee_type, fee_amount, students(name, status)")
      .eq("tenant_id", profile.tenant_id)
      .eq("class_id", classId)
      .eq("status", "ACTIVE") as { data: Member[] | null };
    setMembers((memberRows ?? []).filter((m) => !m.students || m.students.status === "ACTIVE"));

    const { data: ruleRows } = await supabase
      .from("schedule_rules")
      .select("id, subject, day_of_week, start_time, duration_minutes, location")
      .eq("tenant_id", profile.tenant_id)
      .eq("class_id", classId)
      .eq("active", true) as { data: Rule[] | null };
    setRules(ruleRows ?? []);

    const monthStart = dayjs(`${period}-01`).startOf("month");
    const { data: sessionRows } = await supabase
      .from("sessions")
      .select("id, start_at, subject, status, material")
      .eq("tenant_id", profile.tenant_id)
      .eq("class_id", classId)
      .gte("start_at", monthStart.toISOString())
      .lt("start_at", monthStart.add(1, "month").toISOString())
      .order("start_at") as { data: SessionRow[] | null };
    const rows = sessionRows ?? [];
    setSessions(rows);

    const ids = rows.map((s) => s.id);
    if (ids.length) {
      const { data: attRows } = await supabase
        .from("attendance")
        .select("session_id, student_id, status")
        .eq("tenant_id", profile.tenant_id)
        .in("session_id", ids) as { data: AttRow[] | null };
      setAttendance(attRows ?? []);
    } else {
      setAttendance([]);
    }

    setLoading(false);
  }, [classId, period]);
  useEffect(() => { fetchData(); }, [fetchData]);

  const summary = useMemo(() => {
    const monthly = members.filter((m) => m.fee_type !== "PER_SESSION");
    const perSession = members.filter((m) => m.fee_type === "PER_SESSION");
    const monthlyPotential = monthly.reduce((sum, m) => sum + (Number(m.fee_amount) || Number(cls?.default_fee_amount) || 0), 0);
    const held = sessions.filter((s) => s.status === "DONE");
    const present = attendance.filter((a) => a.status === "PRESENT").length;
    const absent = attendance.filter((a) => a.status.startsWith("ABSENT")).length;
    const avgPresent = held.length ? (present / held.length) : 0;
    const perSessionRevenue = attendance
      .filter((a) => a.status !== "ABSENT_FREE")
      .reduce((sum, a) => {
        const member = perSession.find((m) => m.student_id === a.student_id);
        return sum + (Number(member?.fee_amount) || 0);
      }, 0);
    const sessionRevenue = held.length * perSession.reduce((sum, m) => sum + (Number(m.fee_amount) || 0), 0);
    return { monthly, perSession, monthlyPotential, held, present, absent, avgPresent, perSessionRevenue, sessionRevenue, income: monthlyPotential + sessionRevenue };
  }, [members, sessions, attendance, cls]);

  const attFor = (sessionId: string) => attendance.filter((a) => a.session_id === sessionId);
  const monthLabel = dayjs(`${period}-01`).format("MMMM YYYY");

  if (loading) {
    return <div className="space-y-4 animate-pulse"><div className="h-28 bg-white rounded-3xl border border-slate-100" /><div className="h-64 bg-white rounded-3xl border border-slate-100" /></div>;
  }
  if (notFound || !cls) {
    return (
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm py-20 text-center">
        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-category text-3xl text-slate-300" /></div>
        <p className="text-sm text-slate-500">Kelas tidak ditemukan.</p>
        <Link href="/dashboard/classes" className="inline-block mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Kembali ke Kelas</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-xl">{cls.name.charAt(0).toUpperCase()}</div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{cls.name}</h1>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${cls.class_type === "GROUP" ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-600"}`}>{cls.class_type}</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${cls.status === "ACTIVE" ? "bg-success-50 text-success-700" : "bg-slate-100 text-slate-600"}`}>{cls.status === "ACTIVE" ? "Aktif" : "Nonaktif"}</span>
              </div>
              <p className="text-sm text-slate-500 mt-1">{cls.subject} · {cls.duration_minutes} menit{cls.location ? ` · ${cls.location}` : ""} · {members.length} peserta</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/schedule?tab=tetap" className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"><i className="ti ti-calendar-plus" />Atur Jadwal</Link>
            <Link href="/dashboard/classes" className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"><i className="ti ti-users" />Kelola Peserta</Link>
            <Link href="/dashboard/attendance" className="px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 flex items-center gap-1.5"><i className="ti ti-clipboard-check" />Absensi</Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-slate-800">Jadwal tetap</h2>
              <Link href="/dashboard/schedule?tab=tetap" className="text-xs font-semibold text-brand-700 hover:underline">Ubah</Link>
            </div>
            {rules.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada jadwal tetap untuk kelas ini.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[...rules].sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time)).map((rule) => {
                  const start = dayjs(`2000-01-01T${rule.start_time}`);
                  return (
                    <div key={rule.id} className="rounded-xl border border-slate-100 px-4 py-3">
                      <div className="text-sm font-semibold text-slate-800">{DAYS[rule.day_of_week]} · {rule.start_time}–{start.add(rule.duration_minutes, "minute").format("HH:mm")}</div>
                      <div className="text-[11px] text-slate-500">{rule.duration_minutes} menit{rule.location ? ` · ${rule.location}` : ""}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">Riwayat sesi</h2>
                <p className="text-xs text-slate-500">{monthLabel} · {summary.held.length} sesi selesai</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setPeriod(dayjs(`${period}-01`).subtract(1, "month").format("YYYY-MM"))} className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"><i className="ti ti-chevron-left" /></button>
                <button onClick={() => setPeriod(dayjs(`${period}-01`).add(1, "month").format("YYYY-MM"))} className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"><i className="ti ti-chevron-right" /></button>
              </div>
            </div>
            {sessions.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-500">Belum ada sesi bulan ini.</p>
                <Link href="/dashboard/schedule" className="inline-block mt-3 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">Lihat Jadwal</Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {[...sessions].sort((a, b) => b.start_at.localeCompare(a.start_at)).map((sess) => {
                  const rows = attFor(sess.id);
                  const present = rows.filter((r) => r.status === "PRESENT").length;
                  const absent = rows.filter((r) => r.status.startsWith("ABSENT")).length;
                  return (
                    <div key={sess.id} className="px-6 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800">{dayjs(sess.start_at).format("ddd, D MMM · HH:mm")}</div>
                        <div className="text-[11px] text-slate-500 truncate">{sess.material || "Materi belum diisi"}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rows.length > 0 && (
                          <span className="text-[11px] font-semibold text-slate-600">
                            <span className="text-success-700">{present} hadir</span>{absent > 0 ? ` · ${absent} absen` : ""}
                          </span>
                        )}
                        <span className={`text-[11px] font-bold px-2 py-1 rounded-full ${sess.status === "DONE" ? "bg-success-50 text-success-700" : sess.status === "CANCELLED" ? "bg-slate-100 text-slate-600" : "bg-brand-50 text-brand-700"}`}>{sessionStatusLabel(sess.status)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <h2 className="text-base font-bold text-slate-800">Peserta</h2>
              <span className="text-[11px] font-semibold text-slate-500">{members.length} siswa</span>
            </div>
            {members.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada peserta. Tambahkan lewat tombol Kelola Peserta.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {members.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                    <Link prefetch={false} href={`/dashboard/students/${m.student_id}`} className="text-sm font-semibold text-slate-800 hover:text-brand-700">{m.students?.name ?? "Siswa"}</Link>
                    <span className="text-sm font-semibold text-slate-700">
                      {formatRupiah(Number(m.fee_amount) || Number(cls.default_fee_amount) || 0)}
                      <span className="text-[11px] font-medium text-slate-500"> /{m.fee_type === "PER_SESSION" ? "pertemuan" : "bulan"}</span>
                    </span>
                  </div>
                ))}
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
                { label: "Sesi selesai", value: summary.held.length, icon: "ti-calendar-check", tone: "text-brand-700 bg-brand-50" },
                { label: "Hadir", value: summary.present, icon: "ti-check", tone: "text-success-700 bg-success-50" },
                { label: "Absen", value: summary.absent, icon: "ti-x", tone: "text-warning-700 bg-warning-50" },
                { label: "Rata hadir", value: summary.avgPresent.toFixed(1), icon: "ti-users", tone: "text-slate-700 bg-slate-100" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-slate-100 p-3">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${stat.tone}`}><i className={`ti ${stat.icon}`} /></div>
                  <div className="mt-2 text-xl font-bold text-slate-900">{stat.value}</div>
                  <div className="text-[11px] font-medium text-slate-500">{stat.label}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-100 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Potensi bulan ini</div>
              <div className="mt-1 text-lg font-bold text-slate-900">{formatRupiah(summary.income)}</div>
              <div className="text-[11px] text-slate-500">
                {summary.monthly.length > 0 && `${formatRupiah(summary.monthlyPotential)} bulanan`}
                {summary.monthly.length > 0 && summary.perSession.length > 0 && " + "}
                {summary.perSession.length > 0 && `${summary.sessionRevenue} dari sesi`}
                {summary.monthly.length === 0 && summary.perSession.length === 0 && "Tarif peserta belum diisi"}
              </div>
            </div>
            <p className="mt-3 text-[11px] text-slate-500">Tagihan tiap peserta dibuat dari menu Tagihan, digabung dengan les privatnya.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
