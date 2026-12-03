"use client";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import dayjs from "dayjs";
import { useFeedback } from "@/components/UiFeedback";
import { formatRupiah, generateInvoiceNo } from "@/lib/format";
import { computeDueDate, getMonthIsoBounds, resolvePerSessionUnit } from "@/lib/attendanceBilling";

type SessionRow = {
  id: string;
  subject: string;
  start_at: string;
  status: string;
  student_id: string | null;
  class_id: string | null;
  students: { name: string } | null;
  classes: { name: string } | null;
};
type AttendanceRow = { id: string; session_id: string; student_id: string; status: string; note: string | null };
type StudentOpt = { id: string; name: string };

export default function AttendancePage() {
  const { toast } = useFeedback();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [date, setDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [participants, setParticipants] = useState<StudentOpt[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTenant = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase
      .from("profiles")
      .select("tenant_id")
      .eq("id", session.user.id)
      .single() as { data: { tenant_id: string } | null };
    if (profile) setTenantId(profile.tenant_id);
  }, []);
  useEffect(() => { fetchTenant(); }, [fetchTenant]);

  const fetchSessions = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    const start = dayjs(date).startOf("day").toISOString();
    const end = dayjs(date).endOf("day").toISOString();
    const { data } = await supabase
      .from("sessions")
      .select("id, subject, start_at, status, student_id, class_id, students(name), classes(name)")
      .eq("tenant_id", tenantId)
      .gte("start_at", start)
      .lte("start_at", end)
      .order("start_at") as { data: SessionRow[] | null };
    setSessions(data ?? []);
    setLoading(false);
    if (data && data.length && (!selected || !data.some((s) => s.id === selected))) {
      setSelected(data[0].id);
    } else if (!data?.length) {
      setSelected(null);
    }
  }, [tenantId, date, selected]);
  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  const fetchAttendance = useCallback(async () => {
    if (!selected || !tenantId) { setRows([]); setParticipants([]); return; }
    const { data } = await supabase
      .from("attendance")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("session_id", selected) as { data: AttendanceRow[] | null };
    setRows(data ?? []);
    const sess = sessions.find((s) => s.id === selected);
    if (!sess) { setParticipants([]); return; }
    if (sess.class_id) {
      const { data: members } = await supabase.from("class_members").select("student_id").eq("tenant_id", tenantId).eq("class_id", sess.class_id).eq("status", "ACTIVE") as { data: { student_id: string }[] | null };
      const ids = members?.map((m) => m.student_id) ?? [];
      if (!ids.length) return setParticipants([]);
      const { data } = await supabase.from("students").select("id, name").eq("tenant_id", tenantId).eq("status", "ACTIVE").in("id", ids) as { data: StudentOpt[] | null };
      setParticipants(data ?? []);
    } else if (sess.student_id) {
      const { data } = await supabase.from("students").select("id, name").eq("tenant_id", tenantId).eq("id", sess.student_id).maybeSingle() as { data: StudentOpt | null };
      setParticipants(data ? [data] : []);
    } else setParticipants([]);
  }, [selected, tenantId, sessions]);
  useEffect(() => { fetchAttendance(); }, [fetchAttendance]);

  const syncPerSessionFee = async (studentId: string, sessionStartAt: string) => {
    if (!tenantId) return null;
    const { data: student } = await supabase
      .from("students")
      .select("id, name, fee_type, fee_amount, pricing_plan_id")
      .eq("id", studentId)
      .maybeSingle() as {
      data: { id: string; name: string; fee_type: string; fee_amount: number; pricing_plan_id: string | null } | null;
    };
    if (!student) return null;

    let plan: { billing_type: string; amount: number } | null = null;
    if (student.pricing_plan_id) {
      const { data: planRow } = await supabase
        .from("pricing_plans")
        .select("billing_type, amount")
        .eq("id", student.pricing_plan_id)
        .maybeSingle() as { data: { billing_type: string; amount: number } | null };
      plan = planRow;
    }

    const { isPerSession, unitAmount } = resolvePerSessionUnit(student, plan);
    if (!isPerSession) return { synced: false as const, reason: "monthly" as const };

    const period = dayjs(sessionStartAt).format("YYYY-MM");
    const { startIso, endIso } = getMonthIsoBounds(period);

    const { data: billableRows } = await supabase
      .from("attendance")
      .select("id, sessions!inner(start_at)")
      .eq("tenant_id", tenantId)
      .eq("student_id", studentId)
      .eq("billable", true)
      .gte("sessions.start_at", startIso)
      .lt("sessions.start_at", endIso) as { data: { id: string }[] | null };

    const quantity = billableRows?.length ?? 0;

    const { data: existingFee } = await supabase
      .from("fees")
      .select("id")
      .eq("tenant_id", tenantId)
      .eq("student_id", studentId)
      .eq("period", period)
      .eq("status", "UNPAID")
      .eq("source_type", "ATTENDANCE")
      .maybeSingle() as { data: { id: string } | null };

    if (quantity === 0) {
      if (existingFee) {
        await supabase.from("fees").delete().eq("id", existingFee.id);
      }
      return { synced: true as const, quantity: 0, amount: 0, studentName: student.name };
    }

    const amount = quantity * unitAmount;
    const description = `${student.name} · ${quantity} sesi (${period})`;

    if (existingFee) {
      const { error } = await supabase
        .from("fees")
        .update({ amount, quantity, unit_amount: unitAmount, description } as never)
        .eq("id", existingFee.id);
      if (error) throw error;
    } else {
      const { data: ts } = await supabase
        .from("teacher_settings")
        .select("default_due_day")
        .eq("tenant_id", tenantId)
        .maybeSingle() as { data: { default_due_day: number | null } | null };

      const { error } = await supabase.from("fees").insert({
        tenant_id: tenantId,
        student_id: studentId,
        period,
        description,
        amount,
        quantity,
        unit_amount: unitAmount,
        due_date: computeDueDate(period, ts?.default_due_day),
        status: "UNPAID",
        source_type: "ATTENDANCE",
        calculation_status: "FINAL",
        invoice_no: generateInvoiceNo(),
      } as never);
      if (error) throw error;
    }

    return { synced: true as const, quantity, amount, studentName: student.name };
  };

  const mark = async (studentId: string, status: string) => {
    if (!tenantId || !selected) return;
    const sess = sessions.find((s) => s.id === selected);
    const existing = rows.find((r) => r.student_id === studentId);
    const billable = status !== "ABSENT_FREE";

    if (existing) {
      const { error } = await supabase
        .from("attendance")
        .update({ status, billable } as never)
        .eq("id", existing.id);
      if (error) return toast(error.message, "error");
      setRows((prev) => prev.map((r) => (r.id === existing.id ? { ...r, status } : r)));
    } else {
      const { data, error } = await supabase
        .from("attendance")
        .insert({ tenant_id: tenantId, session_id: selected, student_id: studentId, status, billable } as never)
        .select() as { data: AttendanceRow[] | null; error: { message: string } | null };
      if (error) return toast(error.message, "error");
      if (data) setRows((prev) => [...prev, data[0]]);
    }

    // Tandai sesi DONE otomatis agar langsung muncul di Laporan
    if (sess && sess.status === "SCHEDULED") {
      await supabase.from("sessions").update({ status: "DONE" } as never).eq("id", sess.id);
      setSessions((prev) => prev.map((s) => (s.id === sess.id ? { ...s, status: "DONE" } : s)));
    }

    // Sinkronkan ke menu Tagihan untuk siswa bertarif per sesi
    if (sess) {
      try {
        const res = await syncPerSessionFee(studentId, sess.start_at);
        if (res?.synced) {
          toast(
            res.quantity > 0
              ? `Absensi disimpan & tagihan ${res.studentName} (${res.quantity} sesi = ${formatRupiah(res.amount)}) masuk ke menu Tagihan.`
              : `Absensi disimpan (gratis) & tagihan ${res.studentName} diperbarui.`,
            "success"
          );
          return;
        }
      } catch (err: unknown) {
        toast("Absensi tersimpan, tapi gagal sinkron tagihan: " + (err as Error).message, "error");
        return;
      }
    }

    toast("Kehadiran disimpan & sesi ditandai selesai.", "success");
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Absensi</h1>
          <p className="text-sm text-slate-600 mt-1">
            Tandai kehadiran per sesi. Sesi otomatis selesai dan tagihan per sesi langsung masuk ke menu Tagihan.
          </p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-4 flex flex-col gap-2 lg:col-span-1">
          <h3 className="text-sm font-bold text-slate-700 px-2">Sesi {dayjs(date).format("DD MMM YYYY")}</h3>
          {loading ? (
            <p className="text-sm text-slate-500 px-2">Memuat...</p>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-slate-500 px-2 py-8 text-center">Tidak ada sesi.</p>
          ) : (
            sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelected(s.id)}
                className={`text-left p-3 rounded-xl border flex justify-between items-center ${
                  selected === s.id ? "bg-brand-50 border-brand-200" : "bg-white border-slate-100 hover:bg-slate-50"
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-slate-800">{s.classes?.name ?? s.students?.name ?? "-"}</div>
                  <div className="text-xs text-slate-600">
                    {s.subject} · {dayjs(s.start_at).format("HH:mm")}
                  </div>
                </div>
                <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-slate-100 text-slate-700">
                  {s.status === "DONE" ? "Selesai" : selected === s.id && rows.length ? "Ada data" : "Terjadwal"}
                </span>
              </button>
            ))
          )}
        </div>
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 lg:col-span-2">
          {!selected ? (
            <p className="text-sm text-slate-500 text-center py-12">Pilih sesi di kiri.</p>
          ) : (
            (() => {
              const sess = sessions.find((s) => s.id === selected);
              if (!sess) return <p className="text-sm text-slate-500">Sesi tidak ditemukan.</p>;
              if (!participants.length) return <p className="text-sm text-slate-500">{sess.class_id ? "Belum ada anggota aktif di kelas ini." : "Sesi ini tanpa siswa terikat. Hubungkan siswa atau kelas di jadwal."}</p>;
              return (
                <div className="space-y-4">
                  <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center font-bold text-brand-700">{sess.classes?.name?.charAt(0) ?? sess.students?.name?.charAt(0) ?? "?"}</div><div><div className="font-bold text-slate-800">{sess.classes?.name ?? sess.students?.name ?? "Kelas"}</div><div className="text-xs text-slate-600">{sess.subject} · {participants.length} siswa</div></div></div>
                  <div className="space-y-3">{participants.map((student) => {
                    const att = rows.find((r) => r.student_id === student.id);
                    return <div key={student.id} className="rounded-2xl border border-slate-100 p-4 space-y-3"><div className="flex justify-between items-center"><span className="font-semibold text-sm text-slate-800">{student.name}</span><span className="text-xs text-slate-500">{att ? `Status: ${att.status}` : "Belum ditandai"}</span></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-2">{[
                      { v: "PRESENT", label: "Hadir", color: "bg-success-50 text-success-700 border-success-200" },
                      { v: "ABSENT_BILLABLE", label: "Absen (Tagih)", color: "bg-warning-50 text-warning-700 border-warning-200" },
                      { v: "ABSENT_FREE", label: "Absen (Gratis)", color: "bg-slate-100 text-slate-600 border-slate-200" },
                    ].map((b) => <button key={b.v} onClick={() => mark(student.id, b.v)} className={`px-3 py-2.5 rounded-xl border text-sm font-bold ${att?.status === b.v ? b.color : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>{b.label}</button>)}</div></div>;
                  })}</div>
                  <p className="text-xs text-slate-600">
                    Billable otomatis: Hadir &amp; Absen (Tagih) memperbarui tagihan per sesi; Absen (Gratis) tidak ditagih.
                  </p>
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
}
