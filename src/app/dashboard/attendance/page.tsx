"use client";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import dayjs from "dayjs";
import { useFeedback } from "@/components/UiFeedback";
import { formatRupiah } from "@/lib/format";
import { subjectUnitPrice, classUnitPrice, type SubjectFeeRow } from "@/lib/students";

type SessionRow = {
  id: string;
  subject: string;
  start_at: string;
  status: string;
  material: string | null;
  student_id: string | null;
  class_id: string | null;
  students: { name: string } | null;
  classes: { name: string } | null;
};
type AttendanceRow = { id: string; session_id: string; student_id: string; status: string; note: string | null };
type StudentOpt = { id: string; name: string; fee_type?: string | null; fee_amount?: number | null };
type MemberFee = { fee_type: string | null; fee_amount: number | null };

const STATUS_LABEL: Record<string, string> = { PRESENT: "Hadir", ABSENT_BILLABLE: "Absen (Tagih)", ABSENT_FREE: "Absen (Gratis)" };

export default function AttendancePage() {
  const { toast } = useFeedback();
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [date, setDate] = useState(dayjs().format("YYYY-MM-DD"));
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [participants, setParticipants] = useState<StudentOpt[]>([]);
  const [enrollments, setEnrollments] = useState<Record<string, SubjectFeeRow[]>>({});
  const [memberFees, setMemberFees] = useState<Record<string, MemberFee>>({});
  const [packages, setPackages] = useState<Record<string, { id: string; subject: string; remaining: number }[]>>({});
  const [material, setMaterial] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkSaving, setBulkSaving] = useState(false);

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
      .select("id, subject, start_at, status, material, student_id, class_id, students(name), classes(name)")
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
    if (!selected || !tenantId) { setRows([]); setParticipants([]); setEnrollments({}); setMemberFees({}); setPackages({}); return; }
    const { data } = await supabase
      .from("attendance")
      .select("*")
      .eq("tenant_id", tenantId)
      .eq("session_id", selected) as { data: AttendanceRow[] | null };
    setRows(data ?? []);
    const sess = sessions.find((s) => s.id === selected);
    if (!sess) { setParticipants([]); setEnrollments({}); setMemberFees({}); return; }
    setMaterial(sess.material ?? "");

    let list: StudentOpt[] = [];
    const fees: Record<string, MemberFee> = {};
    if (sess.class_id) {
      const { data: members } = await supabase.from("class_members").select("student_id, fee_type, fee_amount").eq("tenant_id", tenantId).eq("class_id", sess.class_id).eq("status", "ACTIVE") as { data: { student_id: string; fee_type: string | null; fee_amount: number | null }[] | null };
      const ids = members?.map((m) => m.student_id) ?? [];
      for (const m of members ?? []) fees[m.student_id] = { fee_type: m.fee_type, fee_amount: m.fee_amount };
      if (ids.length) {
        const { data: studentsData } = await supabase.from("students").select("id, name, fee_type, fee_amount").eq("tenant_id", tenantId).eq("status", "ACTIVE").in("id", ids) as { data: StudentOpt[] | null };
        list = studentsData ?? [];
      }
    } else if (sess.student_id) {
      const { data } = await supabase.from("students").select("id, name, fee_type, fee_amount").eq("tenant_id", tenantId).eq("id", sess.student_id).maybeSingle() as { data: StudentOpt | null };
      list = data ? [data] : [];
    }
    setParticipants(list);
    setMemberFees(fees);

    // Tarif per mapel: dipakai untuk menulis unit_price/charge_amount di absensi.
    if (!list.length) { setEnrollments({}); setPackages({}); return; }
    const enrollmentQuery = await supabase
      .from("student_subjects")
      .select("student_id, subject, fee_type, fee_amount, billing_timing, package_sessions")
      .eq("tenant_id", tenantId)
      .eq("status", "ACTIVE")
      .in("student_id", list.map((s) => s.id)) as {
      data: (SubjectFeeRow & { student_id: string })[] | null;
      error: { message: string } | null;
    };
    // Migrasi 019 belum jalan: mode bayar tidak tersedia, mapel tetap dipakai.
    const enrollmentRows = enrollmentQuery.error
      ? (await supabase
          .from("student_subjects")
          .select("student_id, subject, fee_type, fee_amount")
          .eq("tenant_id", tenantId)
          .eq("status", "ACTIVE")
          .in("student_id", list.map((s) => s.id)) as { data: (SubjectFeeRow & { student_id: string })[] | null }).data
      : enrollmentQuery.data;
    const map: Record<string, SubjectFeeRow[]> = {};
    for (const row of enrollmentRows ?? []) (map[row.student_id] ??= []).push(row);
    setEnrollments(map);

    // Paket pertemuan aktif: pertemuan berikutnya memotong kuota paket,
    // bukan jadi tagihan per sesi baru.
    const { data: packageRows, error: packageError } = await supabase
      .from("fees")
      .select("id, student_id, subject, quantity, created_at")
      .eq("tenant_id", tenantId)
      .eq("charge_mode", "PACKAGE")
      .in("student_id", list.map((s) => s.id))
      .order("created_at") as {
      data: { id: string; student_id: string; subject: string | null; quantity: number | null }[] | null;
      error: { message: string } | null;
    };
    if (packageError || !packageRows) { setPackages({}); return; }

    const packageIds = packageRows.map((row) => row.id);
    const usedByFee: Record<string, number> = {};
    if (packageIds.length) {
      const { data: linked } = await supabase
        .from("attendance")
        .select("fee_id")
        .in("fee_id", packageIds) as { data: { fee_id: string | null }[] | null };
      for (const row of linked ?? []) if (row.fee_id) usedByFee[row.fee_id] = (usedByFee[row.fee_id] ?? 0) + 1;
    }
    const packageMap: Record<string, { id: string; subject: string; remaining: number }[]> = {};
    for (const row of packageRows) {
      const remaining = Math.max(Math.round(Number(row.quantity) || 0), 0) - (usedByFee[row.id] ?? 0);
      if (remaining <= 0) continue;
      (packageMap[row.student_id] ??= []).push({ id: row.id, subject: row.subject ?? "", remaining });
    }
    setPackages(packageMap);
  }, [selected, tenantId, sessions]);
  useEffect(() => { fetchAttendance(); }, [fetchAttendance]);

  /** Paket aktif yang menanggung pertemuan mapel ini (kalau ada). */
  const packageFor = (studentId: string, subject: string | null | undefined) => {
    const key = (subject ?? "").trim().toLowerCase();
    return (packages[studentId] ?? []).find((row) => row.subject.trim().toLowerCase() === key) ?? null;
  };

  const unitFor = (student: StudentOpt, sess: SessionRow) => {
    // Kelas grup: tarif peserta kelas (class_members) yang berlaku, bukan snapshot siswa.
    if (sess.class_id) {
      const member = memberFees[student.id];
      if (member) return classUnitPrice(member);
    }
    return subjectUnitPrice(enrollments[student.id], sess.subject, { fee_type: student.fee_type, fee_amount: student.fee_amount });
  };

  /** Simpan materi pertemuan (satu baris untuk semua peserta). */
  const saveMaterial = async () => {
    if (!selected) return;
    const sess = sessions.find((s) => s.id === selected);
    if (!sess || (sess.material ?? "") === material) return;
    const { error } = await supabase.from("sessions").update({ material } as never).eq("id", selected);
    if (error) {
      toast("Materi gagal disimpan. Jalankan migrasi 017_faseF_kartu_jadwal.sql.", "error");
      return;
    }
    setSessions((prev) => prev.map((s) => (s.id === selected ? { ...s, material } : s)));
    toast("Materi pertemuan disimpan.", "success");
  };

  /** Simpan satu baris absensi. Nominal per mapel ditulis supaya Generate Tagihan akurat. */
  const applyMark = async (student: StudentOpt, status: string, sess: SessionRow): Promise<boolean> => {
    if (!tenantId || !selected) return false;
    const existing = rows.find((r) => r.student_id === student.id);
    const billable = status !== "ABSENT_FREE";
    const unit = unitFor(student, sess);
    const pkg = billable ? packageFor(student.id, sess.subject) : null;
    const base = { status, billable };
    const charge = {
      unit_price: billable ? unit.unitAmount : 0,
      // Pertemuan yang ditanggung paket tidak menambah tagihan baru.
      charge_amount: billable && !pkg ? unit.unitAmount : 0,
      ...(pkg ? { fee_id: pkg.id } : {}),
    };

    if (existing) {
      const { error } = await supabase.from("attendance").update({ ...base, ...charge } as never).eq("id", existing.id);
      if (error) {
        // Database lama tanpa kolom tarif tetap bisa menyimpan status.
        const missingCharge = error.message.includes("unit_price") || error.message.includes("charge_amount");
        if (!missingCharge) {
          toast(error.message, "error");
          return false;
        }
        const retry = await supabase.from("attendance").update(base as never).eq("id", existing.id);
        if (retry.error) {
          toast(retry.error.message, "error");
          return false;
        }
      }
      setRows((prev) => prev.map((r) => (r.id === existing.id ? { ...r, status } : r)));
    } else {
      const { data, error } = await supabase
        .from("attendance")
        .insert({ tenant_id: tenantId, session_id: selected, student_id: student.id, ...base, ...charge } as never)
        .select() as { data: AttendanceRow[] | null; error: { message: string } | null };
      if (error) {
        const missingCharge = error.message.includes("unit_price") || error.message.includes("charge_amount");
        if (!missingCharge) {
          toast(error.message, "error");
          return false;
        }
        const retry = await supabase
          .from("attendance")
          .insert({ tenant_id: tenantId, session_id: selected, student_id: student.id, ...base } as never)
          .select() as { data: AttendanceRow[] | null; error: { message: string } | null };
        if (retry.error) {
          toast(retry.error.message, "error");
          return false;
        }
        const inserted = retry.data?.[0];
        if (inserted) setRows((prev) => [...prev, inserted]);
        return true;
      }
      if (data) setRows((prev) => [...prev, data[0]]);
    }
    return true;
  };

  const mark = async (student: StudentOpt, status: string) => {
    const sess = sessions.find((s) => s.id === selected);
    if (!sess) return;
    setSavingId(student.id);
    const ok = await applyMark(student, status, sess);
    setSavingId(null);
    if (!ok) return;

    // Sesi otomatis selesai begitu ada absensi, agar muncul di Laporan.
    if (sess.status === "SCHEDULED") {
      await supabase.from("sessions").update({ status: "DONE" } as never).eq("id", sess.id);
      setSessions((prev) => prev.map((s) => (s.id === sess.id ? { ...s, status: "DONE" } : s)));
    }

    const unit = unitFor(student, sess);
    toast(
      unit.isPerSession
        ? `Absensi disimpan — ${formatRupiah(unit.unitAmount)}/sesi masuk saat Generate Tagihan.`
        : "Absensi disimpan & sesi ditandai selesai.",
      "success"
    );
  };

  const markAllPresent = async () => {
    const sess = sessions.find((s) => s.id === selected);
    if (!sess || !participants.length) return;
    setBulkSaving(true);
    let failed = 0;
    for (const student of participants) {
      const ok = await applyMark(student, "PRESENT", sess);
      if (!ok) failed++;
    }
    if (sess.status === "SCHEDULED") {
      await supabase.from("sessions").update({ status: "DONE" } as never).eq("id", sess.id);
      setSessions((prev) => prev.map((s) => (s.id === sess.id ? { ...s, status: "DONE" } : s)));
    }
    setBulkSaving(false);
    toast(failed ? `${participants.length - failed} siswa ditandai hadir, ${failed} gagal.` : "Semua siswa ditandai hadir.", failed ? "error" : "success");
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Absensi</h1>
          <p className="text-sm text-slate-600 mt-1">
            Tandai kehadiran per sesi. Mapel per sesi dihitung otomatis saat Generate Tagihan.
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
              const doneCount = participants.filter((p) => rows.some((r) => r.student_id === p.id)).length;
              return (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center font-bold text-brand-700">{sess.classes?.name?.charAt(0) ?? sess.students?.name?.charAt(0) ?? "?"}</div><div><div className="font-bold text-slate-800">{sess.classes?.name ?? sess.students?.name ?? "Kelas"}</div><div className="text-xs text-slate-600">{sess.subject} · {participants.length} siswa · {doneCount} ditandai</div></div></div>
                    <button onClick={markAllPresent} disabled={bulkSaving || doneCount === participants.length} className="px-3 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold disabled:opacity-40 flex items-center gap-1.5"><i className={`ti ${bulkSaving ? "ti-loader-2 animate-spin" : "ti-checks"}`} />Tandai semua hadir</button>
                  </div>
                  <label className="block">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Materi pertemuan (opsional)</span>
                    <input
                      value={material}
                      onChange={(e) => setMaterial(e.target.value)}
                      onBlur={saveMaterial}
                      placeholder="Contoh: pecahan senilai"
                      className="mt-1 w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none"
                    />
                  </label>
                  <div className="space-y-3">{participants.map((student) => {
                    const att = rows.find((r) => r.student_id === student.id);
                    const unit = unitFor(student, sess);
                    return <div key={student.id} className="rounded-2xl border border-slate-100 p-4 space-y-3">
                      <div className="flex justify-between items-center gap-2">
                        <div>
                          <span className="font-semibold text-sm text-slate-800">{student.name}</span>
                          {unit.isPerSession && <span className="ml-2 text-[11px] font-semibold text-brand-700">{formatRupiah(unit.unitAmount)}/sesi</span>}
                        </div>
                        <span className={`text-xs font-semibold ${att ? "text-slate-600" : "text-slate-400"}`}>{att ? STATUS_LABEL[att.status] ?? att.status : "Belum ditandai"}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">{[
                        { v: "PRESENT", label: "Hadir", color: "bg-success-50 text-success-700 border-success-200" },
                        { v: "ABSENT_BILLABLE", label: "Absen (Tagih)", color: "bg-warning-50 text-warning-700 border-warning-200" },
                        { v: "ABSENT_FREE", label: "Absen (Gratis)", color: "bg-slate-100 text-slate-600 border-slate-200" },
                      ].map((b) => <button key={b.v} onClick={() => mark(student, b.v)} disabled={savingId === student.id} className={`px-3 py-2.5 rounded-xl border text-sm font-bold disabled:opacity-60 ${att?.status === b.v ? b.color : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>{b.label}</button>)}</div>
                    </div>;
                  })}</div>
                  <p className="text-xs text-slate-600">
                    Hadir &amp; Absen (Tagih) terhitung sebagai sesi bertarif. Absen (Gratis) tidak ditagih. Tagihan per sesi dibuat saat menekan Generate Tagihan.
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
