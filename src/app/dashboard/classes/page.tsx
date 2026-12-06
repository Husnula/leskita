"use client";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useFeedback } from "@/components/UiFeedback";
const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none";
type ClassRow = { id: string; name: string; class_type: string; subject: string; location: string | null; status: string; duration_minutes: number; default_fee_type: string; default_fee_amount: number };
type StudentOpt = { id: string; name: string; subject: string };
type MemberRow = { id: string; student_id: string; fee_type: string; fee_amount: number; billing_timing?: string | null; package_sessions?: number | null; students: { name: string } | null };
export default function ClassesPage() {
  const { toast, confirm } = useFeedback();
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [membersClass, setMembersClass] = useState<ClassRow | null>(null);
  const [memberToAdd, setMemberToAdd] = useState("");
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", subject: "", class_type: "GROUP", location: "", duration_minutes: 90, default_fee_amount: 0 });
  const fetchData = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', session.user.id).single() as { data: { tenant_id: string } | null };
    if (!profile) return;
    setTenantId(profile.tenant_id);
    const { data } = await supabase.from('classes').select('*').eq('tenant_id', profile.tenant_id).order('created_at', { ascending: false }) as { data: ClassRow[] | null };
    const { data: studentData } = await supabase.from('students').select('id, name, subject').eq('tenant_id', profile.tenant_id).eq('status', 'ACTIVE') as { data: StudentOpt[] | null };
    setClasses(data ?? []); setStudents(studentData ?? []); setLoading(false);
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);
  const openAdd = () => { setEditingId(null); setForm({ name: "", subject: "", class_type: "GROUP", location: "", duration_minutes: 90, default_fee_amount: 0 }); setIsOpen(true); };
  const openEdit = (c: ClassRow) => { setEditingId(c.id); setForm({ name: c.name, subject: c.subject, class_type: c.class_type, location: c.location ?? "", duration_minutes: c.duration_minutes, default_fee_amount: Number(c.default_fee_amount) }); setIsOpen(true); };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.subject.trim()) return toast("Nama & mapel wajib.", "error");
    if (!tenantId) return;
    if (editingId) {
      const { error } = await supabase.from('classes').update({ name: form.name, subject: form.subject, class_type: form.class_type, location: form.location || null, duration_minutes: Number(form.duration_minutes), default_fee_amount: Number(form.default_fee_amount) } as never).eq('id', editingId);
      if (error) return toast(error.message, "error");
    } else {
      const { error } = await supabase.from('classes').insert({ tenant_id: tenantId, name: form.name, subject: form.subject, class_type: form.class_type, location: form.location || null, duration_minutes: Number(form.duration_minutes), default_fee_amount: Number(form.default_fee_amount) } as never);
      if (error) return toast(error.message, "error");
    }
    setIsOpen(false); fetchData();
    toast("Kelas disimpan.", "success");
  };
  const handleDelete = async (id: string) => {
    if (!(await confirm("Hapus kelas ini?"))) return;
    const { error } = await supabase.from('classes').delete().eq('id', id);
    if (error) return toast(error.message, "error");
    setClasses(p => p.filter(c => c.id !== id));
    toast("Kelas dihapus.", "success");
  };
  const manageMembers = async (c: ClassRow) => {
    if (!tenantId) return;
    const first = await supabase.from('class_members').select('id, student_id, fee_type, fee_amount, billing_timing, package_sessions, students(name)').eq('tenant_id', tenantId).eq('class_id', c.id).eq('status', 'ACTIVE') as { data: MemberRow[] | null; error: { message: string } | null };
    // Migrasi 019 belum jalan: mode bayar tidak tersedia.
    const result = first.error
      ? await supabase.from('class_members').select('id, student_id, fee_type, fee_amount, students(name)').eq('tenant_id', tenantId).eq('class_id', c.id).eq('status', 'ACTIVE') as { data: MemberRow[] | null; error: { message: string } | null }
      : first;
    if (result.error) return toast(result.error.message, "error");
    setMembersClass(c); setMembers(result.data ?? []); setMemberToAdd("");
  };
  /** Ubah cara bayar peserta: bayar di akhir atau paket pertemuan (bayar di awal). */
  const updateMemberTiming = async (member: MemberRow, timing: string) => {
    const quota = Number(member.package_sessions) || 8;
    const { error } = await supabase.from('class_members').update({ billing_timing: timing, package_sessions: quota } as never).eq('id', member.id);
    if (error) return toast(error.message, "error");
    setMembers(prev => prev.map(m => m.id === member.id ? { ...m, billing_timing: timing, package_sessions: quota } : m));
    toast(timing === 'PREPAID' ? `Peserta memakai paket ${quota} pertemuan.` : "Peserta kembali bayar di akhir.", "success");
  };
  const addMember = async () => {
    if (!tenantId || !membersClass || !memberToAdd || isAddingMember) return;
    setIsAddingMember(true);
    try {
      const { data: inserted, error } = await supabase.from('class_members').insert({ tenant_id: tenantId, class_id: membersClass.id, student_id: memberToAdd, fee_type: membersClass.default_fee_type, fee_amount: membersClass.default_fee_amount } as never).select('id').single() as { data: { id: string } | null; error: { message: string } | null };
      if (error) return toast(error.message, "error");
      const student = students.find(s => s.id === memberToAdd);
      if (student && inserted) setMembers(prev => [...prev, { id: inserted.id, student_id: student.id, fee_type: membersClass.default_fee_type, fee_amount: membersClass.default_fee_amount, students: { name: student.name } }]);
      setMemberToAdd("");
      toast("Siswa ditambahkan ke kelas.", "success");
    } finally { setIsAddingMember(false); }
  };
  const removeMember = async (member: MemberRow) => {
    if (!tenantId) return;
    const { error } = await supabase.from('class_members').delete().eq('tenant_id', tenantId).eq('id', member.id);
    if (error) return toast(error.message, "error");
    setMembers(prev => prev.filter(m => m.id !== member.id));
    toast("Siswa dikeluarkan dari kelas.", "success");
  };
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div><h1 className="text-2xl font-bold text-slate-900 tracking-tight">Kelas</h1><p className="text-sm text-slate-500 mt-1">Kelola kelas individu / grup & tarif default.</p></div>
        <button onClick={openAdd} className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center gap-2"><i className="ti ti-plus" />Buat Kelas</button>
      </div>
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead><tr className="border-b border-slate-100 bg-slate-50/50">{["Nama","Tipe","Mapel","Durasi","Tarif","Lokasi",""].map(h=><th key={h} className="px-6 py-4 text-[11px] font-bold uppercase text-slate-400">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100/80">
              {loading ? Array.from({length:3}).map((_,i)=><tr key={i}><td colSpan={7} className="px-6 py-4"><div className="h-5 bg-slate-100 rounded animate-pulse" /></td></tr>)
              : classes.length===0 ? <tr><td colSpan={7} className="py-20 text-center"><div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-category text-3xl text-slate-300" /></div><p className="text-sm text-slate-500">Belum ada kelas. Buat kelas pertama.</p></td></tr>
              : classes.map(c=>(
                <tr key={c.id} className="hover:bg-slate-50 group">
                  <td className="px-6 py-4 text-sm font-bold text-slate-800"><Link prefetch={false} href={`/dashboard/classes/${c.id}`} className="hover:text-brand-700">{c.name}</Link></td>
                  <td className="px-6 py-4"><span className={`text-[11px] font-bold px-2 py-1 rounded-full ${c.class_type==='GROUP'?'bg-brand-50 text-brand-700':'bg-slate-100 text-slate-600'}`}>{c.class_type}</span></td>
                  <td className="px-6 py-4 text-sm text-slate-600">{c.subject}</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{c.duration_minutes} menit</td>
                  <td className="px-6 py-4 text-sm font-semibold text-slate-800">Rp {Number(c.default_fee_amount).toLocaleString('id-ID')}</td>
                  <td className="px-6 py-4 text-sm text-slate-600">{c.location ?? '-'}</td>
                  <td className="px-6 py-4 text-right"><div className="flex justify-end gap-1.5"><Link prefetch={false} href={`/dashboard/classes/${c.id}`} title="Kartu kelas" className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:border-brand-300 hover:text-brand-600"><i className="ti ti-id-badge-2" /></Link><button onClick={()=>manageMembers(c)} title="Kelola siswa" className="h-8 px-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold flex items-center gap-1 hover:border-brand-300 hover:text-brand-600"><i className="ti ti-users" />Siswa</button><button onClick={()=>openEdit(c)} title="Edit" className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:border-brand-300 hover:text-brand-600"><i className="ti ti-pencil" /></button><button onClick={()=>handleDelete(c.id)} title="Hapus" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-danger-500 flex items-center justify-center hover:bg-danger-50"><i className="ti ti-trash" /></button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {isOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><h3 className="text-lg font-bold text-slate-800">{editingId ? "Edit Kelas" : "Buat Kelas"}</h3><button onClick={()=>setIsOpen(false)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"><i className="ti ti-x" /></button></div>
            <form onSubmit={handleSubmit} className="p-6 grid grid-cols-2 gap-4">
              <div className="col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Nama Kelas</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} className={inputClass} required /></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Mapel</label><input value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} className={inputClass} required /></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Tipe</label><select value={form.class_type} onChange={e=>setForm({...form,class_type:e.target.value})} className={inputClass}><option value="GROUP">GROUP</option><option value="INDIVIDUAL">INDIVIDUAL</option></select></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Durasi (menit)</label><input type="number" value={form.duration_minutes} onChange={e=>setForm({...form,duration_minutes:Number(e.target.value)})} className={inputClass} min={15} /></div>
              <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Tarif Default</label><input type="number" value={form.default_fee_amount} onChange={e=>setForm({...form,default_fee_amount:Number(e.target.value)})} className={inputClass} min={0} /></div>
              <div className="col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Lokasi</label><input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} className={inputClass} placeholder="Online / Ruang A" /></div>
              <div className="col-span-2 flex justify-end gap-3 pt-2"><button type="button" onClick={()=>setIsOpen(false)} className="px-5 py-2.5 rounded-xl font-semibold text-slate-600">Batal</button><button type="submit" className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white">Simpan</button></div>
            </form>
          </div>
        </div>
      )}
      {membersClass && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><div><h3 className="text-lg font-bold text-slate-800">Anggota Kelas</h3><p className="text-xs text-slate-500">{membersClass.name}</p></div><button onClick={()=>setMembersClass(null)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"><i className="ti ti-x" /></button></div>
            <div className="p-6 space-y-4">
              <div className="flex gap-2"><select value={memberToAdd} onChange={e=>setMemberToAdd(e.target.value)} className={inputClass}><option value="">-- Pilih siswa aktif --</option>{students.filter(s=>!members.some(m=>m.student_id===s.id)).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><button onClick={addMember} disabled={!memberToAdd || isAddingMember} className="px-4 rounded-xl bg-brand-600 text-white text-sm font-semibold disabled:opacity-50">{isAddingMember ? "Menambahkan..." : "Tambah"}</button></div>
              {members.length ? <div className="divide-y divide-slate-100">{members.map(m=><div key={m.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{m.students?.name ?? "Siswa"}</p><p className="text-xs text-slate-500">{m.fee_type === 'PER_SESSION' ? 'Per sesi' : 'Bulanan'} · Rp {Number(m.fee_amount).toLocaleString('id-ID')}{m.billing_timing === 'PREPAID' ? ` · paket ${Number(m.package_sessions) || 8} pertemuan` : ''}</p></div><div className="flex items-center gap-2 shrink-0"><select value={m.billing_timing ?? "ARREAR"} onChange={(e)=>updateMemberTiming(m, e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"><option value="ARREAR">Bayar di akhir</option><option value="PREPAID">Paket</option></select><button onClick={()=>removeMember(m)} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-danger-500 border border-danger-200 hover:bg-danger-50">Keluarkan</button></div></div>)}</div> : <p className="py-6 text-center text-sm text-slate-500">Belum ada anggota kelas.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
