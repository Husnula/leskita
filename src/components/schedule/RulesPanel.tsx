"use client";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import dayjs from "dayjs";
import { useFeedback } from "@/components/UiFeedback";

const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none";
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

type Rule = {
  id: string;
  subject: string;
  day_of_week: number;
  start_time: string;
  duration_minutes: number;
  location: string | null;
  active: boolean;
  student_id: string | null;
  class_id: string | null;
  students: { name: string } | null;
  classes: { name: string } | null;
};
type StudentOpt = { id: string; name: string; subject: string | null };
type ClassOpt = { id: string; name: string; subject: string; duration_minutes: number; location: string | null };
type Slot = { day_of_week: number; start_time: string; duration_minutes: number; location: string };
type RuleGroup = { key: string; name: string; kind: "student" | "class"; id: string; subject: string; rules: Rule[] };

const newSlot = (patch: Partial<Slot> = {}): Slot => ({ day_of_week: 1, start_time: "19:00", duration_minutes: 60, location: "", ...patch });
const timeRange = (rule: Rule) => {
  const start = dayjs(`2000-01-01T${rule.start_time}`);
  return `${rule.start_time}–${start.add(rule.duration_minutes, "minute").format("HH:mm")}`;
};

export default function RulesPanel({ onChanged }: { onChanged?: () => void }) {
  const { toast, confirm } = useFeedback();
  const [rules, setRules] = useState<Rule[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [studentSubjects, setStudentSubjects] = useState<Record<string, string[]>>({});
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState<{ student_id: string; class_id: string; subject: string; slots: Slot[] }>({ student_id: "", class_id: "", subject: "", slots: [newSlot()] });
  const [saving, setSaving] = useState(false);

  const fetchAll = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase.from("profiles").select("tenant_id").eq("id", session.user.id).single() as { data: { tenant_id: string } | null };
    if (!profile) return;
    setTenantId(profile.tenant_id);
    const { data: studs } = await supabase.from("students").select("id, name, subject").eq("tenant_id", profile.tenant_id).eq("status", "ACTIVE") as { data: StudentOpt[] | null };
    setStudents(studs ?? []);

    const options: Record<string, string[]> = {};
    for (const s of studs ?? []) options[s.id] = s.subject ? [s.subject] : [];
    const { data: enrollmentRows, error: enrollmentError } = await supabase
      .from("student_subjects")
      .select("student_id, subject")
      .eq("tenant_id", profile.tenant_id)
      .eq("status", "ACTIVE") as { data: { student_id: string; subject: string }[] | null; error: { message: string } | null };
    if (!enrollmentError && enrollmentRows) {
      for (const row of enrollmentRows) {
        const list = options[row.student_id] ?? [];
        if (!list.some((subject) => subject.toLowerCase() === row.subject.toLowerCase())) list.push(row.subject);
        options[row.student_id] = list;
      }
    }
    setStudentSubjects(options);

    const { data: cls } = await supabase.from("classes").select("id, name, subject, duration_minutes, location").eq("tenant_id", profile.tenant_id).eq("status", "ACTIVE").eq("class_type", "GROUP") as { data: ClassOpt[] | null };
    setClasses(cls ?? []);

    try {
      const response = await fetch("/api/schedule-rules", { headers: { Authorization: "Bearer " + session.access_token } });
      const result = await response.json();
      if (!response.ok || !result.ready) { setLoadError(result.message || "Jadwal gagal dimuat."); setRules([]); }
      else { setLoadError(""); setRules(result.rules ?? []); }
    } catch { setLoadError("Jadwal gagal dimuat. Periksa koneksi lalu coba lagi."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);

  const openAdd = () => { setForm({ student_id: "", class_id: "", subject: "", slots: [newSlot()] }); setIsOpen(true); };
  const updateSlot = (index: number, patch: Partial<Slot>) => {
    setForm((prev) => ({ ...prev, slots: prev.slots.map((slot, i) => (i === index ? { ...slot, ...patch } : slot)) }));
  };
  const addSlot = () => setForm((prev) => ({ ...prev, slots: [...prev.slots, newSlot()] }));
  const removeSlot = (index: number) => setForm((prev) => (prev.slots.length > 1 ? { ...prev, slots: prev.slots.filter((_, i) => i !== index) } : prev));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return;
    if (!form.student_id && !form.class_id) return toast("Pilih siswa atau kelas dulu.", "error");
    if (!form.subject.trim()) return toast("Mapel wajib.", "error");
    const slots = form.slots.filter((slot) => slot.start_time);
    if (slots.length === 0) return toast("Minimal satu slot jadwal.", "error");
    setSaving(true);
    try {
      const payload = slots.map((slot) => ({
        tenant_id: tenantId,
        student_id: form.student_id || null,
        class_id: form.class_id || null,
        subject: form.subject,
        day_of_week: Number(slot.day_of_week),
        start_time: slot.start_time,
        duration_minutes: Number(slot.duration_minutes) || 60,
        location: slot.location || null,
      }));
      const { error } = await supabase.from("schedule_rules").insert(payload as never);
      if (error) throw error;
      setIsOpen(false); await fetchAll(); onChanged?.();
      toast(`${payload.length} slot jadwal disimpan.`, "success");
    } catch (err: unknown) { toast((err as Error).message, "error"); } finally { setSaving(false); }
  };
  const toggleActive = async (r: Rule) => {
    const { error } = await supabase.from("schedule_rules").update({ active: !r.active } as never).eq("id", r.id);
    if (error) return toast(error.message, "error");
    setRules(prev => prev.map(x => x.id === r.id ? { ...x, active: !r.active } : x));
    onChanged?.();
  };
  const handleDelete = async (id: string) => {
    if (!(await confirm("Hapus slot ini?"))) return;
    const { error } = await supabase.from("schedule_rules").delete().eq("id", id);
    if (error) return toast(error.message, "error");
    setRules(p => p.filter(x => x.id !== id));
    onChanged?.();
    toast("Slot dihapus.", "success");
  };

  const groups: RuleGroup[] = [];
  const groupMap = new Map<string, RuleGroup>();
  for (const rule of rules) {
    const key = `${rule.class_id ?? rule.student_id ?? "none"}|${rule.subject.toLowerCase()}`;
    let group = groupMap.get(key);
    if (!group) {
      group = {
        key,
        name: rule.classes?.name ?? rule.students?.name ?? "Tanpa siswa/kelas",
        kind: rule.class_id ? "class" : "student",
        id: (rule.class_id ?? rule.student_id) ?? "",
        subject: rule.subject,
        rules: [],
      };
      groupMap.set(key, group);
      groups.push(group);
    }
    group.rules.push(rule);
  }
  for (const group of groups) group.rules.sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time));

  const formSubjectOptions = form.student_id ? (studentSubjects[form.student_id] ?? []) : [];
  const availableSubjectOptions = form.subject && !formSubjectOptions.some((s) => s.toLowerCase() === form.subject.toLowerCase())
    ? [form.subject, ...formSubjectOptions]
    : formSubjectOptions;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          Pola mingguan. Pertemuan pekan ini dibuat otomatis dari daftar ini — tidak perlu tekan Generate.
        </p>
        <button disabled={loading || !!loadError} onClick={openAdd} className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"><i className="ti ti-plus" />Tambah Jadwal Tetap</button>
      </div>

      {loadError && <div role="alert" className="rounded-2xl border border-warning-200 bg-warning-50 p-4 text-sm text-slate-700">{loadError}<button onClick={fetchAll} className="block mt-2 font-semibold text-brand-700">Coba lagi</button></div>}

      {loading ? (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-8"><div className="h-5 bg-slate-100 rounded animate-pulse" /></div>
      ) : groups.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm py-16 text-center"><div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-repeat text-3xl text-slate-300" /></div><p className="text-sm text-slate-500">Belum ada jadwal tetap. Tambahkan siswa/kelas dan slot pekannya.</p></div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {groups.map((group) => {
            const activeCount = group.rules.filter((r) => r.active).length;
            return (
              <div key={group.key} className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${group.kind === "class" ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-600"}`}>{group.kind === "class" ? "Kelas" : "Privat"}</span>
                      <a href={group.kind === "class" ? `/dashboard/classes/${group.id}` : `/dashboard/students/${group.id}`} className="text-base font-bold text-slate-800 hover:text-brand-700">{group.name}</a>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold">{group.subject}</span>
                      <span>{activeCount}×/pekan{activeCount !== group.rules.length ? ` · ${group.rules.length - activeCount} nonaktif` : ""}</span>
                    </div>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {group.rules.map((rule) => (
                    <div key={rule.id} className="px-6 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800">{DAYS[rule.day_of_week]} · {timeRange(rule)}</div>
                        <div className="text-[11px] text-slate-500">{rule.duration_minutes} menit{rule.location ? ` · ${rule.location}` : ""}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button onClick={() => toggleActive(rule)} className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${rule.active ? "bg-success-50 text-success-700 border-success-200" : "bg-slate-100 text-slate-600 border-slate-200"}`}>{rule.active ? "Aktif" : "Nonaktif"}</button>
                        <button onClick={() => handleDelete(rule.id)} title="Hapus slot" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-danger-500 flex items-center justify-center hover:bg-danger-50"><i className="ti ti-trash" /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><div><h3 className="text-lg font-bold text-slate-800">Tambah Jadwal Tetap</h3><p className="text-xs text-slate-500">Satu siswa/kelas, beberapa slot per pekan.</p></div><button onClick={() => setIsOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"><i className="ti ti-x" /></button></div>
            <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 overflow-y-auto">
                <div className="sm:col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Siswa atau kelas</label><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><select value={form.student_id} onChange={e => { const v = e.target.value; const options = studentSubjects[v] ?? []; const st = students.find(s => s.id === v); setForm({ ...form, student_id: v, class_id: "", subject: options[0] ?? st?.subject ?? form.subject }); }} className={inputClass}><option value="">-- Pilih siswa privat --</option>{students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><select value={form.class_id} onChange={e => { const v = e.target.value; const cl = classes.find(c => c.id === v); setForm({ ...form, class_id: v, student_id: "", subject: cl?.subject ?? form.subject }); }} className={inputClass}><option value="">-- Pilih kelas kelompok --</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.subject})</option>)}</select></div></div>
                <div className="sm:col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Mapel *</label>
                  {form.class_id ? (
                    <div className={`${inputClass} flex items-center justify-between gap-2 bg-slate-100 text-slate-600`}><span>{form.subject || "-"}</span><span className="text-[11px] font-medium">Ikut mapel kelas</span></div>
                  ) : availableSubjectOptions.length > 0 ? (
                    <select value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} className={inputClass} required>
                      <option value="">— Pilih mapel —</option>
                      {availableSubjectOptions.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
                    </select>
                  ) : (
                    <input value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} className={inputClass} required placeholder="Matematika" />
                  )}
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-semibold text-slate-700">Slot per Pekan *</label>
                    <button type="button" onClick={addSlot} className="px-3 py-1.5 rounded-lg border border-brand-200 bg-brand-50 text-xs font-bold text-brand-700 hover:bg-brand-100 flex items-center gap-1"><i className="ti ti-plus text-sm" />Tambah Slot</button>
                  </div>
                  <div className="space-y-2">
                    {form.slots.map((slot, index) => (
                      <div key={index} className="grid grid-cols-[1fr_90px_80px_1fr_36px] gap-2 items-center">
                        <select value={slot.day_of_week} onChange={e => updateSlot(index, { day_of_week: Number(e.target.value) })} className={inputClass}>{DAYS.map((day, i) => <option key={i} value={i}>{day}</option>)}</select>
                        <input type="time" value={slot.start_time} onChange={e => updateSlot(index, { start_time: e.target.value })} className={inputClass} required />
                        <input type="number" min={15} step={15} value={slot.duration_minutes} onChange={e => updateSlot(index, { duration_minutes: Number(e.target.value) })} className={inputClass} title="Durasi (menit)" />
                        <input value={slot.location} onChange={e => updateSlot(index, { location: e.target.value })} className={inputClass} placeholder="Lokasi" />
                        <button type="button" onClick={() => removeSlot(index)} disabled={form.slots.length === 1} title="Hapus slot" className="w-9 h-[42px] rounded-lg border border-slate-200 bg-white text-danger-500 flex items-center justify-center hover:bg-danger-50 disabled:opacity-40"><i className="ti ti-trash text-base" /></button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">Contoh: Senin 19.00 (60 menit) dan Rabu 20.00 (60 menit). Durasi boleh beda tiap slot.</p>
                </div>
              </div>
              <div className="flex justify-end gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50 shrink-0"><button type="button" onClick={() => setIsOpen(false)} className="px-5 py-2.5 rounded-xl font-semibold text-slate-600">Batal</button><button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white disabled:opacity-50 flex items-center gap-2">{saving ? <><i className="ti ti-loader-2 animate-spin" /> Menyimpan...</> : "Simpan Jadwal"}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
