"use client";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import dayjs from "dayjs";
import { useFeedback } from "@/components/UiFeedback";
const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none";
const DAYS = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
type Rule = { id: string; subject: string; day_of_week: number; start_time: string; duration_minutes: number; location: string | null; active: boolean; student_id: string | null; class_id: string | null; students: { name: string } | null; classes: { name: string } | null };
type StudentOpt = { id: string; name: string; subject: string | null };
type ClassOpt = { id: string; name: string; subject: string; duration_minutes: number; location: string | null };
export default function ScheduleRulesPage() {
  const { toast, confirm } = useFeedback();
  const [rules, setRules] = useState<Rule[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [studentSubjects, setStudentSubjects] = useState<Record<string, string[]>>({});
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState({ student_id: "", class_id: "", subject: "", day_of_week: 1, start_time: "14:00", duration_minutes: 90, location: "" });
  const [generating, setGenerating] = useState(false);
  const fetchAll = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', session.user.id).single() as { data: { tenant_id: string } | null };
    if (!profile) return;
    setTenantId(profile.tenant_id);
    const { data: studs } = await supabase.from('students').select('id, name, subject').eq('tenant_id', profile.tenant_id).eq('status','ACTIVE') as { data: StudentOpt[] | null };
    setStudents(studs ?? []);
    // Mapel per siswa (bisa lebih dari satu mapel privat).
    const options: Record<string, string[]> = {};
    for (const s of studs ?? []) options[s.id] = s.subject ? [s.subject] : [];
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
    const { data: cls } = await supabase.from('classes').select('id, name, subject, duration_minutes, location').eq('tenant_id', profile.tenant_id).eq('status', 'ACTIVE').eq('class_type', 'GROUP') as { data: ClassOpt[] | null };
    setClasses(cls ?? []);
    try {
      const response = await fetch('/api/schedule-rules', { headers: { Authorization: 'Bearer ' + session.access_token } });
      const result = await response.json();
      if (!response.ok || !result.ready) { setLoadError(result.message || "Jadwal gagal dimuat."); setRules([]); }
      else { setLoadError(""); setRules(result.rules ?? []); }
    } catch { setLoadError("Jadwal gagal dimuat. Periksa koneksi lalu coba lagi."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return;
    if (!form.subject.trim()) return toast("Mapel wajib.", "error");
    const { error } = await supabase.from('schedule_rules').insert({ tenant_id: tenantId, student_id: form.student_id || null, class_id: form.class_id || null, subject: form.subject, day_of_week: Number(form.day_of_week), start_time: form.start_time, duration_minutes: Number(form.duration_minutes), location: form.location || null } as never);
    if (error) return toast(error.message, "error");
    setIsOpen(false); fetchAll();
    toast("Rule jadwal ditambahkan.", "success");
  };
  const toggleActive = async (r: Rule) => {
    const { error } = await supabase.from('schedule_rules').update({ active: !r.active } as never).eq('id', r.id);
    if (error) return toast(error.message, "error");
    setRules(prev=>prev.map(x=>x.id===r.id?{...x,active:!r.active}:x));
  };
  const handleDelete = async (id: string) => {
    if (!(await confirm("Hapus rule?"))) return;
    const { error } = await supabase.from('schedule_rules').delete().eq('id', id);
    if (error) return toast(error.message, "error");
    setRules(p=>p.filter(x=>x.id!==id));
    toast("Rule dihapus.", "success");
  };
  const generateWeek = async () => {
    if (!tenantId) return;
    if (rules.filter(r=>r.active).length===0) return toast("Tidak ada rule aktif.", "info");
    setGenerating(true);
    try {
      const monday = dayjs().startOf('week').add(1,'day');
      const payload: { tenant_id: string; student_id: string | null; class_id: string | null; subject: string; start_at: string; duration_minutes: number; location: string | null; status: string }[] = [];
      for (let d=0; d<7; d++) {
        const date = monday.add(d,'day');
        const dow = date.day();
        for (const r of rules.filter(x=>x.active && x.day_of_week===dow)) {
          const [hh,mm] = r.start_time.split(":").map(Number);
          const start = date.hour(hh).minute(mm).second(0).millisecond(0);
          const iso = start.toISOString();
          payload.push({ tenant_id: tenantId, student_id: r.student_id, class_id: r.class_id, subject: r.subject, start_at: iso, duration_minutes: r.duration_minutes, location: r.location, status: 'SCHEDULED' });
        }
      }
      if (payload.length===0) return toast("Tidak ada rule untuk minggu ini.", "info");
      const { error } = await supabase.from('sessions').insert(payload as never);
      if (error) throw error;
      toast(`Berhasil generate ${payload.length} sesi minggu ini. Cek Jadwal.`, "success");
    } catch (err: unknown) { toast((err as Error).message, "error"); } finally { setGenerating(false); }
  };
  const formSubjectOptions = form.student_id ? (studentSubjects[form.student_id] ?? []) : [];
  const availableSubjectOptions = form.subject && !formSubjectOptions.some((s) => s.toLowerCase() === form.subject.toLowerCase())
    ? [form.subject, ...formSubjectOptions]
    : formSubjectOptions;
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div><h1 className="text-2xl font-bold text-slate-900 tracking-tight">Jadwal Rutin</h1><p className="text-sm text-slate-500 mt-1">Rule mingguan → generate sesi otomatis.</p></div>
        <div className="flex flex-col sm:flex-row gap-3"><button onClick={generateWeek} disabled={generating || loading || !!loadError} className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50"><i className={`ti ${generating?'ti-loader-2 animate-spin':'ti-calendar-plus'}`} />Generate Minggu Ini</button><button disabled={loading || !!loadError} onClick={()=>setIsOpen(true)} className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2"><i className="ti ti-plus" />Tambah Rule</button></div>
      </div>
      {loadError && <div role="alert" className="rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-slate-700">{loadError}<button onClick={fetchAll} className="block mt-2 font-semibold text-brand-700">Coba lagi</button></div>}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className={`w-full text-left border-collapse ${rules.length ? "min-w-[800px]" : ""}`}>
            <thead><tr className="border-b border-slate-100 bg-slate-50/50">{["Hari","Jam","Mapel","Siswa / Kelas","Lokasi","Aktif",""].map(h=><th key={h} className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={7} className="px-6 py-8"><div className="h-5 bg-slate-100 rounded animate-pulse" /></td></tr>
              : loadError ? <tr><td colSpan={7} className="p-6 text-sm text-slate-500 text-center">Jadwal belum dapat ditampilkan.</td></tr> : rules.length===0 ? <tr><td colSpan={7} className="py-20 text-center"><div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-repeat text-3xl text-slate-300" /></div><p className="text-sm text-slate-500">Belum ada rule. Atur jadwal tetap mingguan.</p></td></tr>
              : rules.map(r=>(
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4 text-sm font-bold text-slate-800">{DAYS[r.day_of_week]}</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{r.start_time} · {r.duration_minutes}m</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{r.subject}</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{r.classes?.name ?? r.students?.name ?? '-'}</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{r.location ?? '-'}</td>
                  <td className="px-6 py-4"><button onClick={()=>toggleActive(r)} className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${r.active?'bg-success-50 text-success-700 border-success-200':'bg-slate-100 text-slate-600 border-slate-200'}`}>{r.active?'Aktif':'Nonaktif'}</button></td>
                  <td className="px-6 py-4 text-right"><button onClick={()=>handleDelete(r.id)} className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-danger-500 flex items-center justify-center"><i className="ti ti-trash" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><h3 className="text-lg font-bold text-slate-800">Tambah Rule Rutin</h3><button onClick={()=>setIsOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"><i className="ti ti-x" /></button></div>
            <form onSubmit={handleSubmit} className="p-6 grid grid-cols-2 gap-4">
              <div className="col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Siswa atau kelas (opsional)</label><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><select value={form.student_id} onChange={e=>{ const v=e.target.value; const options = studentSubjects[v] ?? []; const st=students.find(s=>s.id===v); setForm({...form,student_id:v,class_id:"", subject: options[0] ?? st?.subject ?? form.subject}); }} className={inputClass}><option value="">-- Privat / tanpa siswa --</option>{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><select value={form.class_id} onChange={e=>{ const v=e.target.value; const cl=classes.find(c=>c.id===v); setForm({...form,class_id:v,student_id:"",subject:cl?.subject ?? form.subject,duration_minutes:cl?.duration_minutes ?? form.duration_minutes,location:cl?.location ?? form.location}); }} className={inputClass}><option value="">-- Tanpa kelas kelompok --</option>{classes.map(c=><option key={c.id} value={c.id}>{c.name} ({c.subject})</option>)}</select></div></div>
              <div className="col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Mapel *</label>
                {form.class_id ? (
                  <div className={`${inputClass} flex items-center justify-between gap-2 bg-slate-100 text-slate-600`}><span>{form.subject || "-"}</span><span className="text-[11px] font-medium">Ikut mapel kelas</span></div>
                ) : availableSubjectOptions.length > 0 ? (
                  <select value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} className={inputClass} required>
                    <option value="">— Pilih mapel —</option>
                    {availableSubjectOptions.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                  </select>
                ) : (
                  <input value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} className={inputClass} required />
                )}
              </div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Hari *</label><select value={form.day_of_week} onChange={e=>setForm({...form,day_of_week:Number(e.target.value)})} className={inputClass}>{DAYS.map((d,i)=><option key={i} value={i}>{d}</option>)}</select></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Jam *</label><input type="time" value={form.start_time} onChange={e=>setForm({...form,start_time:e.target.value})} className={inputClass} required /></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Durasi (menit)</label><input type="number" value={form.duration_minutes} onChange={e=>setForm({...form,duration_minutes:Number(e.target.value)})} className={inputClass} min={15} /></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Lokasi</label><input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} className={inputClass} placeholder="Online / Ruang A" /></div>
              <div className="col-span-2 flex justify-end gap-3 pt-2"><button type="button" onClick={()=>setIsOpen(false)} className="px-5 py-2.5 rounded-xl font-semibold text-slate-600">Batal</button><button type="submit" className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white">Simpan Rule</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
