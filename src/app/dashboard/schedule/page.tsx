"use client";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import dayjs, { type Dayjs } from "dayjs";
import 'dayjs/locale/id';
import { useFeedback } from "@/components/UiFeedback";
import RulesPanel from "@/components/schedule/RulesPanel";
import {
  groupWeekEntities,
  jakartaIso,
  jakartaToday,
  mondayOf,
  sessionsOfEntity,
} from "@/lib/schedule";
dayjs.locale('id');

const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400";
const DAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function FormField({ label, required, children, span2 }: { label: string; required?: boolean; children: React.ReactNode; span2?: boolean }) {
  return <div className={`flex flex-col gap-2 ${span2 ? 'col-span-2' : ''}`}><label className="text-sm font-semibold text-slate-700">{label}{required && <span className="text-danger-500 ml-1">*</span>}</label>{children}</div>;
}

type SessionRow = { id: string; start_at: string; duration_minutes: number; subject: string; material: string | null; location: string | null; status: string; student_id: string | null; class_id: string | null; students: { name: string } | null; classes: { name: string } | null };
type StudentOpt = { id: string; name: string; subject: string | null };
type ClassOpt = { id: string; name: string; subject: string; duration_minutes: number; location: string | null };
type Tab = "pekan" | "tetap" | "kalender";

export default function SchedulePage() {
  const { toast, confirm } = useFeedback();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [studentSubjects, setStudentSubjects] = useState<Record<string, string[]>>({});
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("pekan");
  const [selectedDate, setSelectedDate] = useState(dayjs());
  const [calendarMonth, setCalendarMonth] = useState(dayjs());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ student_id: "", class_id: "", date: dayjs().format("YYYY-MM-DD"), start_time: "14:00", duration_minutes: 90, subject: "", location: "" });
  const ensuredRef = useRef<string>("");

  // Tab bisa dibuka dari link lama (?tab=tetap).
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (param === "tetap" || param === "kalender" || param === "pekan") setTab(param);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', session.user.id).single() as { data: { tenant_id: string } | null };
      if (profile) {
        setTenantId(profile.tenant_id);
        const { data: studentsData } = await supabase.from('students').select('id, name, subject').eq('tenant_id', profile.tenant_id).eq('status', 'ACTIVE');
        if (studentsData) {
          setStudents(studentsData as StudentOpt[]);
          const options: Record<string, string[]> = {};
          for (const s of studentsData as StudentOpt[]) options[s.id] = s.subject ? [s.subject] : [];
          const { data: enrollmentRows, error: enrollmentError } = await supabase
            .from('student_subjects')
            .select('student_id, subject')
            .eq('tenant_id', profile.tenant_id)
            .eq('status', 'ACTIVE') as { data: { student_id: string; subject: string }[] | null; error: { message: string } | null };
          if (!enrollmentError && enrollmentRows) {
            for (const row of enrollmentRows) {
              const list = options[row.student_id] ?? [];
              if (!list.some((subject) => subject.toLowerCase() === row.subject.toLowerCase())) list.push(row.subject);
              options[row.student_id] = list;
            }
          }
          setStudentSubjects(options);
        }
        const { data: classesData } = await supabase.from('classes').select('id, name, subject, duration_minutes, location').eq('tenant_id', profile.tenant_id).eq('status', 'ACTIVE').eq('class_type', 'GROUP');
        if (classesData) setClasses(classesData as ClassOpt[]);
      }
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const weekStart = useMemo(() => mondayOf(selectedDate), [selectedDate]);

  // Tabel pekan selalu butuh 7 hari, jadi ambil rentang pekan untuk semua tab.
  const fetchSessions = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    const start = jakartaIso(weekStart.format("YYYY-MM-DD"), "00:00");
    const end = jakartaIso(weekStart.add(7, "day").format("YYYY-MM-DD"), "00:00");
    const { data } = await supabase.from('sessions').select('*, students(name), classes(name)').eq('tenant_id', tenantId).gte('start_at', start).lt('start_at', end).order('start_at') as { data: SessionRow[] | null };
    setSessions(data ?? []);
    setLoading(false);
  }, [tenantId, weekStart]);
  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  // Pertemuan dibuat otomatis dari jadwal tetap. Pekan berjalan menyiapkan 4 pekan
  // ke depan; pekan lain cukup 1 pekan. Pekan yang sudah lewat tidak dibuat.
  const ensureWeek = useCallback(async (target: Dayjs) => {
    if (!tenantId) return;
    const todayMonday = mondayOf(jakartaToday());
    const from = target.isBefore(todayMonday) ? todayMonday : target;
    const weeks = from.isSame(todayMonday, "day") ? 4 : 1;
    const key = `${from.format("YYYY-MM-DD")}|${weeks}`;
    if (ensuredRef.current === key) return;
    ensuredRef.current = key;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch("/api/sessions/ensure-week", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ from: from.format("YYYY-MM-DD"), weeks }),
      });
      const result = await res.json();
      if (result?.created) await fetchSessions();
    } catch { /* diamkan: jadwal tetap tetap bisa dilihat walau gagal membuat sesi */ }
  }, [tenantId, fetchSessions]);
  useEffect(() => { ensureWeek(weekStart); }, [ensureWeek, weekStart]);

  // Setelah jadwal tetap berubah, izinkan ensure membuat sesi baru lagi.
  const refreshAfterRules = useCallback(async () => {
    ensuredRef.current = "";
    await ensureWeek(weekStart);
    await fetchSessions();
  }, [ensureWeek, fetchSessions, weekStart]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'student_id') {
      const st = students.find(s => s.id === value);
      const options = studentSubjects[value] ?? [];
      setFormData(prev => ({ ...prev, student_id: value, class_id: "", subject: options[0] ?? st?.subject ?? prev.subject }));
    } else if (name === 'class_id') {
      const cl = classes.find(c => c.id === value);
      setFormData(prev => ({ ...prev, class_id: value, student_id: "", subject: cl?.subject ?? prev.subject, duration_minutes: cl?.duration_minutes ?? prev.duration_minutes, location: cl?.location ?? prev.location }));
    } else setFormData(prev => ({ ...prev, [name]: value }));
  };

  const hasOverlapOnDate = async (date: string, newStart: Date, newEnd: Date) => {
    if (!tenantId) return false;
    const { data } = await supabase
      .from('sessions')
      .select('id, start_at, duration_minutes')
      .eq('tenant_id', tenantId)
      .gte('start_at', dayjs(date).startOf('day').toISOString())
      .lte('start_at', dayjs(date).endOf('day').toISOString()) as { data: { id: string; start_at: string; duration_minutes: number }[] | null };
    return (data ?? []).some((row) => {
      if (editingId && row.id === editingId) return false;
      const start = new Date(row.start_at);
      const end = new Date(start.getTime() + row.duration_minutes * 60000);
      return newStart < end && newEnd > start;
    });
  };

  const openAdd = () => {
    setEditingId(null);
    setFormData({ student_id: "", class_id: "", date: selectedDate.format("YYYY-MM-DD"), start_time: "14:00", duration_minutes: 90, subject: "", location: "" });
    setIsModalOpen(true);
  };
  // Klik sel kosong di tabel pekan → langsung terisi siswa/kelas + tanggalnya.
  const openAddOn = (entity: { kind: "student" | "class"; id: string }, date: Dayjs) => {
    setEditingId(null);
    const student = entity.kind === "student" ? students.find((s) => s.id === entity.id) : null;
    const cls = entity.kind === "class" ? classes.find((c) => c.id === entity.id) : null;
    setFormData({
      student_id: entity.kind === "student" ? entity.id : "",
      class_id: entity.kind === "class" ? entity.id : "",
      date: date.format("YYYY-MM-DD"),
      start_time: "14:00",
      duration_minutes: cls?.duration_minutes ?? 90,
      subject: cls?.subject ?? studentSubjects[entity.id]?.[0] ?? student?.subject ?? "",
      location: cls?.location ?? "",
    });
    setIsModalOpen(true);
  };
  const openEdit = (s: SessionRow) => {
    setEditingId(s.id);
    const d = dayjs(s.start_at);
    setSelectedDate(d);
    setFormData({ student_id: s.student_id ?? "", class_id: s.class_id ?? "", date: d.format("YYYY-MM-DD"), subject: s.subject, start_time: d.format('HH:mm'), duration_minutes: s.duration_minutes, location: s.location ?? "" });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return toast("Tenant tidak ditemukan.", "error");
    if (!formData.student_id && !formData.class_id) return toast("Pilih siswa atau kelas.", "error");
    const startDateTime = formData.date + 'T' + formData.start_time + ':00';
    const newStart = new Date(startDateTime);
    const newEnd = new Date(newStart.getTime() + Number(formData.duration_minutes) * 60000);
    if (await hasOverlapOnDate(formData.date, newStart, newEnd)) return toast("Jadwal bentrok dengan sesi lain di hari yang sama.", "error");
    setIsSubmitting(true);
    try {
      if (editingId) {
        const { error } = await supabase.from('sessions').update({ student_id: formData.student_id || null, class_id: formData.class_id || null, start_at: newStart.toISOString(), duration_minutes: Number(formData.duration_minutes), subject: formData.subject, location: formData.location || null } as never).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('sessions').insert({ tenant_id: tenantId, student_id: formData.student_id || null, class_id: formData.class_id || null, start_at: newStart.toISOString(), duration_minutes: Number(formData.duration_minutes), subject: formData.subject, location: formData.location || null, status: 'SCHEDULED' } as never);
        if (error) throw error;
      }
      setIsModalOpen(false); setEditingId(null); setSelectedDate(dayjs(formData.date)); fetchSessions();
      toast("Jadwal sesi disimpan.", "success");
    } catch (err: unknown) { toast("Gagal: " + (err as Error).message, "error"); } finally { setIsSubmitting(false); }
  };
  const handleDelete = async (id: string) => {
    if (!(await confirm("Hapus sesi ini?"))) return;
    const { error } = await supabase.from('sessions').delete().eq('id', id);
    if (error) return toast(error.message, "error");
    setSessions(prev => prev.filter(s => s.id !== id));
    toast("Sesi dihapus.", "success");
  };
  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from('sessions').update({ status } as never).eq('id', id);
    if (error) return toast(error.message, "error");
    setSessions(prev => prev.map(s => s.id === id ? { ...s, status } : s));
  };

  const formSubjectOptions = formData.student_id ? (studentSubjects[formData.student_id] ?? []) : [];
  const subjectOptions = formData.subject && !formSubjectOptions.some((s) => s.toLowerCase() === formData.subject.toLowerCase())
    ? [formData.subject, ...formSubjectOptions]
    : formSubjectOptions;

  const entities = groupWeekEntities(sessions);
  const weekDays = Array.from({ length: 7 }).map((_, i) => weekStart.add(i, "day"));
  const daySessions = sessions.filter((s) => dayjs(s.start_at).isSame(selectedDate, "day"));

  const calendarDaysInMonth = calendarMonth.daysInMonth();
  const calendarStartOffset = (() => {
    const day = calendarMonth.startOf("month").day();
    return day === 0 ? 6 : day - 1;
  })();

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Jadwal</h1>
          <p className="text-sm text-slate-500 mt-1">Pekan ini, jadwal tetap, dan kalender dalam satu tempat.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {([{ id: "pekan", label: "Pekan Ini" }, { id: "tetap", label: "Jadwal Tetap" }, { id: "kalender", label: "Kalender" }] as { id: Tab; label: string }[]).map((item) => (
              <button key={item.id} onClick={() => setTab(item.id)} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${tab === item.id ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"}`}>{item.label}</button>
            ))}
          </div>
          <button onClick={openAdd} className="w-full sm:w-auto px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2"><i className="ti ti-calendar-plus text-lg" />Buat Sesi Baru</button>
        </div>
      </div>

      {tab === "tetap" ? (
        <RulesPanel onChanged={refreshAfterRules} />
      ) : tab === "kalender" ? (
        <div className="flex flex-col xl:flex-row gap-6">
          <div className="xl:w-80 shrink-0 bg-white rounded-3xl border border-slate-100 shadow-sm h-fit p-6">
            <div className="flex justify-between items-center mb-6">
              <h4 className="text-base font-bold text-slate-800 capitalize">{calendarMonth.format('MMMM YYYY')}</h4>
              <div className="flex gap-2">
                <button onClick={() => setCalendarMonth(calendarMonth.subtract(1, 'month'))} className="w-8 h-8 flex items-center justify-center text-slate-400 hover:bg-slate-100 rounded-lg"><i className="ti ti-chevron-left" /></button>
                <button onClick={() => setCalendarMonth(calendarMonth.add(1, 'month'))} className="w-8 h-8 flex items-center justify-center text-slate-400 hover:bg-slate-100 rounded-lg"><i className="ti ti-chevron-right" /></button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-y-2 text-center">
              {['S', 'S', 'R', 'K', 'J', 'S', 'M'].map((d, i) => <div key={i} className="text-xs font-bold text-slate-400 pb-2">{d}</div>)}
              {Array.from({ length: 42 }).map((_, i) => {
                const dayNumber = i - calendarStartOffset + 1;
                if (i < calendarStartOffset || dayNumber > calendarDaysInMonth) return <div key={i} className="aspect-square" />;
                const date = calendarMonth.date(dayNumber);
                const isSelected = selectedDate.isSame(date, "day");
                const isToday = dayjs().isSame(date, "day");
                const hasSession = sessions.some((s) => dayjs(s.start_at).isSame(date, "day"));
                return (
                  <div key={i} onClick={() => { setSelectedDate(date); setCalendarMonth(date); }} className={`relative aspect-square flex items-center justify-center rounded-full text-sm font-semibold cursor-pointer mx-1 ${isSelected ? 'bg-brand-600 text-white shadow-md' : isToday ? 'border-2 border-brand-500 text-brand-600' : 'hover:bg-slate-100 text-slate-700'}`}>
                    {dayNumber}
                    {hasSession && !isSelected && <span className="absolute bottom-1 w-1 h-1 rounded-full bg-brand-500" />}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex-1 bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
              <div className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex flex-col items-center justify-center"><span className="text-[10px] font-bold text-brand-600 uppercase">{selectedDate.format('MMM')}</span><span className="text-sm font-black text-slate-800">{selectedDate.format('DD')}</span></div>
              <div>
                <h3 className="text-base font-bold text-slate-800">Jadwal Harian</h3>
                <p className="text-xs text-slate-500">{selectedDate.format('dddd, D MMMM YYYY')}</p>
              </div>
              <button onClick={openAdd} className="ml-auto px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1"><i className="ti ti-plus" />Sesi</button>
            </div>
            <div className="p-6 flex flex-col gap-4 flex-1">
              {loading ? <div className="flex flex-col items-center justify-center min-h-[300px] gap-3"><i className="ti ti-loader-2 animate-spin text-3xl text-brand-500" /><p className="text-sm text-slate-500">Memuat...</p></div>
                : daySessions.length === 0 ? <div className="flex flex-col items-center justify-center flex-1 min-h-[300px] text-center"><div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-3 border border-slate-100"><i className="ti ti-calendar-off text-3xl text-slate-300" /></div><h3 className="text-lg font-bold text-slate-700">Hari yang Kosong</h3><p className="text-slate-500 text-sm max-w-[250px]">Tidak ada jadwal untuk hari ini.</p></div>
                  : <div className="relative"><div className="absolute left-[39px] top-4 bottom-4 w-px bg-slate-100" /><div className="flex flex-col gap-6 relative">
                    {daySessions.map(session => {
                      const startTime = dayjs(session.start_at);
                      const endTime = startTime.add(session.duration_minutes, 'minute');
                      return <div key={session.id} className="flex gap-4 group">
                        <div className="flex flex-col items-end w-[80px] shrink-0 pt-1 relative bg-white z-10 pr-4"><div className="absolute right-0 top-2 translate-x-[5px] w-2.5 h-2.5 rounded-full bg-brand-500 border-2 border-white ring-4 ring-brand-50" /><div className="text-sm font-bold text-slate-800">{startTime.format('HH:mm')}</div><span className="text-[11px] text-slate-400">{endTime.format('HH:mm')}</span></div>
                        <div className="flex-1 bg-white border border-slate-100 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-sm">{(session.classes?.name ?? session.students?.name)?.charAt(0).toUpperCase() || '?'}</div><div><div className="text-sm font-bold text-slate-800">{session.classes?.name ?? session.students?.name ?? '-'}</div><div className="text-[12px] text-slate-500 flex items-center gap-1"><i className="ti ti-book text-brand-500" /> {session.subject}{session.location ? ` · ${session.location}` : ''}</div></div></div>
                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <select value={session.status} onChange={e => updateStatus(session.id, e.target.value)} className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${session.status === 'DONE' ? 'bg-success-50 text-success-700 border-success-200' : session.status === 'CANCELLED' ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-brand-50 text-brand-700 border-brand-200'}`}>
                              <option value="SCHEDULED">Akan datang</option><option value="DONE">Selesai</option><option value="CANCELLED">Batal</option>
                            </select>
                            <div className="flex gap-1.5 ml-auto sm:ml-0"><button onClick={() => openEdit(session)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-50 text-slate-500 hover:bg-slate-100 border border-slate-200"><i className="ti ti-pencil" /></button><button onClick={() => handleDelete(session.id)} className="w-8 h-8 flex items-center justify-center rounded-lg bg-danger-50 text-danger-500 hover:bg-danger-100 border border-danger-200"><i className="ti ti-trash" /></button></div>
                          </div>
                        </div>
                      </div>;
                    })}
                  </div></div>}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-800">Pekan Ini</h3>
              <p className="text-xs text-slate-500">{weekStart.format('D MMM')} – {weekStart.add(6, 'day').format('D MMM YYYY')} · {entities.length} siswa/kelas</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setSelectedDate(weekStart.subtract(7, 'day'))} className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"><i className="ti ti-chevron-left" /></button>
              <button onClick={() => setSelectedDate(dayjs())} className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">Pekan ini</button>
              <button onClick={() => setSelectedDate(weekStart.add(7, 'day'))} className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"><i className="ti ti-chevron-right" /></button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />)}</div>
          ) : entities.length === 0 ? (
            <div className="py-20 text-center">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-calendar-off text-3xl text-slate-300" /></div>
              <h3 className="text-lg font-bold text-slate-700">Belum ada pertemuan pekan ini</h3>
              <p className="text-slate-500 text-sm max-w-sm mx-auto mt-1">Tambahkan jadwal tetap (Senin 19.00, dst), pertemuan akan dibuat otomatis.</p>
              <button onClick={() => setTab("tetap")} className="mt-4 px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-semibold">Atur Jadwal Tetap</button>
            </div>
          ) : (
            <>
              {/* Mobile: Google Calendar-style 7-day strip + agenda */}
              <div className="md:hidden">
                <div className="grid grid-cols-7 gap-1 px-3 py-3 border-b border-slate-100 bg-slate-50/50">
                  {weekDays.map((day, i) => {
                    const isSelected = day.isSame(selectedDate, "day");
                    const isToday = day.isSame(dayjs(), "day");
                    const hasSession = sessions.some((s) => dayjs(s.start_at).isSame(day, "day"));
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedDate(day)}
                        className={`flex flex-col items-center py-2 rounded-2xl transition-colors ${
                          isSelected
                            ? "bg-brand-600 text-white shadow-sm"
                            : isToday
                              ? "bg-brand-50 text-brand-700"
                              : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        <span className={`text-[10px] font-bold uppercase ${isSelected ? "text-brand-100" : "text-slate-500"}`}>
                          {DAY_SHORT[i]}
                        </span>
                        <span className="text-sm font-bold mt-0.5">{day.date()}</span>
                        <span
                          className={`mt-1 w-1.5 h-1.5 rounded-full ${
                            hasSession ? (isSelected ? "bg-white" : "bg-brand-500") : "bg-transparent"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-bold text-slate-800 capitalize">
                      {selectedDate.format("dddd, D MMMM")}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setFormData({
                          student_id: "",
                          class_id: "",
                          date: selectedDate.format("YYYY-MM-DD"),
                          start_time: "19:00",
                          duration_minutes: 90,
                          subject: "",
                          location: "",
                        });
                        setIsModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-50 text-brand-700 text-xs font-bold hover:bg-brand-100"
                    >
                      <i className="ti ti-plus text-sm" />
                      Tambah sesi
                    </button>
                  </div>

                  {(() => {
                    const daySessions = sessions
                      .filter((s) => dayjs(s.start_at).isSame(selectedDate, "day"))
                      .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());

                    if (daySessions.length === 0) {
                      return (
                        <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50">
                          <i className="ti ti-calendar-off text-2xl text-slate-400" />
                          <p className="text-sm text-slate-600 mt-1">Tidak ada jadwal di hari ini.</p>
                        </div>
                      );
                    }

                    return daySessions.map((s) => {
                      const isGroup = Boolean(s.class_id);
                      const label = s.classes?.name || s.students?.name || "-";
                      const startTime = dayjs(s.start_at);
                      const endTime = startTime.add(s.duration_minutes, "minute");
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => openEdit(s as SessionRow)}
                          className={`w-full text-left flex items-center gap-3 p-3.5 rounded-2xl border transition-all ${
                            s.status === "DONE"
                              ? "bg-success-50/60 border-success-200"
                              : s.status === "CANCELLED"
                                ? "bg-slate-50 border-slate-200 opacity-60"
                                : "bg-white border-slate-200 shadow-sm"
                          }`}
                        >
                          <div className="w-12 shrink-0 text-center">
                            <div className="text-sm font-bold text-slate-900">{startTime.format("HH:mm")}</div>
                            <div className="text-[11px] text-slate-500">{endTime.format("HH:mm")}</div>
                          </div>
                          <div className="w-0.5 self-stretch rounded-full bg-brand-500/40" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                  isGroup ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {isGroup ? "K" : "S"}
                              </span>
                              <span className="text-sm font-bold text-slate-900 truncate">{label}</span>
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5 truncate">
                              {s.subject}
                              {s.location ? ` · ${s.location}` : ""}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2 py-1 rounded-full shrink-0 ${
                              s.status === "DONE"
                                ? "bg-success-100 text-success-700"
                                : s.status === "CANCELLED"
                                  ? "bg-slate-200 text-slate-600"
                                  : "bg-brand-50 text-brand-700"
                            }`}
                          >
                            {s.status === "DONE" ? "Selesai" : s.status === "CANCELLED" ? "Batal" : "Jadwal"}
                          </span>
                        </button>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Desktop: 7-day matrix */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse min-w-[980px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/50">
                      <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 text-left text-[11px] font-bold uppercase text-slate-400 min-w-[170px]">Siswa / Kelas</th>
                      {weekDays.map((day, i) => (
                        <th key={i} className={`px-2 py-3 text-center text-[11px] font-bold uppercase ${day.isSame(dayjs(), 'day') ? 'text-brand-600' : 'text-slate-400'}`}>
                          {DAY_SHORT[i]}<div className="text-[10px] font-semibold normal-case text-slate-400">{day.format('D MMM')}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {entities.map((entity) => (
                      <tr key={entity.key} className="hover:bg-slate-50/40">
                        <td className="sticky left-0 z-10 bg-white px-4 py-3 align-top">
                          <Link prefetch={false} href={entity.kind === "class" ? `/dashboard/classes/${entity.id}` : `/dashboard/students/${entity.id}`} className="flex items-center gap-2 group">
                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${entity.kind === "class" ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-600"}`}>{entity.kind === "class" ? "K" : "S"}</span>
                            <span className="text-sm font-semibold text-slate-800 group-hover:text-brand-700">{entity.name}</span>
                          </Link>
                        </td>
                        {weekDays.map((day, i) => {
                          const cell = sessionsOfEntity(sessions, entity, day);
                          return (
                            <td key={i} className={`px-1.5 py-2 align-top ${day.isSame(dayjs(), 'day') ? 'bg-brand-50/30' : ''}`}>
                              <div className="space-y-1.5">
                                {cell.map((s) => (
                                  <button key={s.id} onClick={() => openEdit(s as SessionRow)} className={`w-full text-left rounded-lg border px-2 py-1.5 transition-all ${s.status === 'DONE' ? 'bg-success-50/60 border-success-200 hover:border-success-300' : s.status === 'CANCELLED' ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200 hover:border-brand-300 hover:shadow-sm'}`}>
                                    <div className="text-[11px] font-bold text-slate-800">{dayjs(s.start_at).format('HH:mm')}</div>
                                    <div className="text-[10px] text-slate-500 truncate">{s.subject}</div>
                                  </button>
                                ))}
                                <button onClick={() => openAddOn(entity, day)} className="w-full rounded-lg border border-dashed border-slate-200 py-1 text-[10px] text-slate-400 hover:border-brand-300 hover:text-brand-600">
                                  {cell.length ? "+" : "+ sesi"}
                                </button>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="px-6 py-3 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap gap-3">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-white border border-slate-300" /> Akan datang</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-success-500" /> Selesai</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-400" /> Batal</span>
            <span className="ml-auto">Klik sesi untuk ubah, klik &quot;+ sesi&quot; untuk menambah.</span>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in-up">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><div><h3 className="text-lg font-bold text-slate-800">{editingId ? "Edit Sesi" : "Buat Sesi Baru"}</h3><p className="text-xs text-slate-500">{formData.date ? dayjs(formData.date).format('dddd, D MMMM YYYY') : "Pilih tanggal"}</p></div><button onClick={() => setIsModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400"><i className="ti ti-x text-xl" /></button></div>
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 p-6 max-h-[75vh] overflow-y-auto">
                <FormField label="Pilih Siswa atau Kelas" required span2><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><select name="student_id" value={formData.student_id} onChange={handleInputChange} className={inputClass} required={!formData.class_id}><option value="">-- Sesi privat --</option>{students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><select name="class_id" value={formData.class_id} onChange={handleInputChange} className={inputClass} required={!formData.student_id}><option value="">-- Kelas kelompok --</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.subject})</option>)}</select></div></FormField>
                <FormField label="Mata Pelajaran" required span2>
                  {formData.class_id ? (
                    <div className={`${inputClass} flex items-center justify-between gap-2 bg-slate-100 text-slate-600`}>
                      <span>{formData.subject || "-"}</span>
                      <span className="text-[11px] font-medium">Ikut mapel kelas</span>
                    </div>
                  ) : subjectOptions.length > 0 ? (
                    <select name="subject" value={formData.subject} onChange={handleInputChange} className={inputClass} required>
                      <option value="">— Pilih mapel —</option>
                      {subjectOptions.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                    </select>
                  ) : (
                    <input type="text" name="subject" value={formData.subject} onChange={handleInputChange} className={inputClass} required />
                  )}
                  {formData.student_id && subjectOptions.length === 0 && <p className="text-[11px] text-slate-500">Siswa ini belum punya mapel terdaftar. Tambahkan dulu di Data Siswa.</p>}
                </FormField>
                <FormField label="Tanggal" required><input type="date" name="date" value={formData.date} onChange={handleInputChange} className={inputClass} required /></FormField>
                <FormField label="Waktu Mulai" required><input type="time" name="start_time" value={formData.start_time} onChange={handleInputChange} className={inputClass} required /></FormField>
                <FormField label="Durasi (Menit)" required><input type="number" name="duration_minutes" value={formData.duration_minutes} onChange={handleInputChange} min={15} step={15} className={inputClass} required /></FormField>
                <FormField label="Lokasi" span2><input type="text" name="location" value={formData.location} onChange={handleInputChange} className={inputClass} placeholder="Ruang A / Online" /></FormField>
              </div>
              <div className="flex justify-between gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50">
                <div>{editingId && <button type="button" onClick={() => { setIsModalOpen(false); handleDelete(editingId); }} className="px-4 py-2.5 rounded-xl font-semibold text-danger-600 hover:bg-danger-50 flex items-center gap-1.5"><i className="ti ti-trash" />Hapus</button>}</div>
                <div className="flex gap-3"><button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 rounded-xl font-semibold text-slate-600">Batal</button><button type="submit" disabled={isSubmitting} className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white flex items-center gap-2 disabled:opacity-50">{isSubmitting ? <><i className="ti ti-loader-2 animate-spin" /> Menyimpan...</> : <><i className="ti ti-calendar-plus" /> {editingId ? "Update" : "Simpan"} Sesi</>}</button></div>
              </div>
            </form>
          </div>
        </div>
      )}

      {tab === "pekan" && sessions.length > 0 && (
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <i className="ti ti-info-circle" />
          {sessions.filter((s) => s.status === "DONE").length} selesai · {sessions.filter((s) => s.status === "SCHEDULED").length} akan datang ·{" "}
          <Link href="/dashboard/attendance" className="font-semibold text-brand-700 hover:underline">tandai kehadiran</Link>
        </p>
      )}
    </div>
  );
}
