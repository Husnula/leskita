"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import { CommandPalette } from "@/components/CommandPalette";
import { PwaInstallButton } from "@/components/PwaProvider";
import { WHATSAPP_URL } from "@/lib/constants";
import { getSubscriptionInfo, getQuotaInfo, formatSubscriptionDate, formatDaysLeft, type SubscriptionInfo } from "@/lib/subscription";
import dayjs from "dayjs";
import { getReadNotificationKeys, saveReadNotifications } from "@/lib/notifications";
type NotifItem = { id: string; title: string; desc: string; time: string; read?: boolean };
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ id: string; email?: string | null } | null>(null);
  const [role, setRole] = useState<string>("TEACHER");
  const [tenantStatus, setTenantStatus] = useState<string>("");
  const [tenantSub, setTenantSub] = useState<SubscriptionInfo | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotifItem[]>([]);
  const [notifCount, setNotifCount] = useState(0);
  const [notifTenantId, setNotifTenantId] = useState<string | null>(null);
  const [notifError, setNotifError] = useState("");
  const [cmdOpen, setCmdOpen] = useState(false);
  const [dynamicCmdItems, setDynamicCmdItems] = useState<{ label: string; href: string; keywords?: string }[]>([]);
  const router = useRouter();
  const pathname = usePathname();
  const fetchNotifs = useCallback(async (tenantId: string, userId: string) => {
    const items: NotifItem[] = [];
    const { data: tenant } = await supabase
      .from('tenants')
      .select('status, trial_end, subscription_end, extra_students, plan:plan_id(name, student_limit)')
      .eq('id', tenantId)
      .single() as { data: ({ status: string; trial_end: string | null; subscription_end: string | null; extra_students: number | null; plan: { name: string; student_limit: number } | null }) | null };
    const { count: totalStudents } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId);
    const { data: recentStudents } = await supabase.from('students').select('id, name, created_at').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(3) as { data: { id: string; name: string; created_at: string }[] | null };
    (recentStudents ?? []).forEach(s => items.push({ id: s.id, title: `Siswa baru: ${s.name}`, desc: `Daftar ${dayjs(s.created_at).format('DD MMM')}`, time: s.created_at }));
    const { data: overdue } = await supabase.from('fees').select('id, period, due_date, amount, students!fees_student_id_fkey(name)').eq('tenant_id', tenantId).neq('status','PAID').limit(5) as { data: { id: string; period: string; due_date: string; students: { name: string } | null }[] | null };
    (overdue ?? []).forEach(f => {
      if (dayjs(f.due_date).isBefore(dayjs(), 'day')) items.push({ id: f.id, title: `Overdue: ${f.students?.name ?? '-'}`, desc: `Periode ${f.period} lewat jatuh tempo`, time: f.due_date });
    });
    const { count: pendingReports } = await supabase.from('reports').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).is('published_at', null);
    if (pendingReports && pendingReports > 0) items.push({ id: 'reports-pending', title: `${pendingReports} laporan draft`, desc: 'Publish agar wali melihat', time: new Date().toISOString() });
    if (tenant) {
      const sub = getSubscriptionInfo(tenant);
      // Pengingat masa aktif — muncul di 7 hari terakhir, atau saat sudah lewat.
      if (sub.hasEnd && sub.isExpired) {
        items.push({ id: 'sub-expired', title: sub.isTrial ? 'Trial sudah berakhir' : 'Langganan sudah berakhir', desc: 'Akun dalam mode baca saja. Hubungi admin untuk aktivasi.', time: new Date().toISOString() });
      } else if (sub.isExpiringSoon) {
        items.push({
          id: 'sub-expiring',
          title: `${sub.isTrial ? 'Trial' : 'Langganan'} ${formatSubscriptionDate(sub.rawEnd)} (${formatDaysLeft(sub.daysLeft)})`,
          desc: `Paket ${sub.planName} — perpanjang agar tidak masuk mode baca saja.`,
          time: sub.rawEnd as string,
        });
      }
      const quota = getQuotaInfo(totalStudents ?? 0, sub.quotaLimit);
      if (quota.isFull) {
        items.push({ id: 'quota-full', title: `Kuota siswa penuh (${quota.used}/${quota.limit})`, desc: 'Siswa nonaktif tetap dihitung. Tambah kuota untuk mendaftarkan siswa baru.', time: new Date().toISOString() });
      } else if (quota.isNearlyFull) {
        items.push({ id: 'quota-nearly', title: `Kuota siswa tersisa ${quota.remaining}`, desc: `Terpakai ${quota.used} dari ${quota.limit} slot (siswa nonaktif tetap dihitung).`, time: new Date().toISOString() });
      }
    }
    items.sort((a,b)=> new Date(b.time).getTime() - new Date(a.time).getTime());
    let readKeys: string[] = [];
    try { readKeys = getReadNotificationKeys(localStorage, 'leskita:notifs:' + userId + ':' + tenantId); } catch { /* Report storage failures when marking as read. */ }
    const unread = items.filter(n => !readKeys.includes(n.id + ':' + n.title + ':' + n.desc));
    setNotifTenantId(tenantId);
    setNotifs(unread);
    setNotifCount(unread.length);
  }, []);
  useEffect(() => {
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.push("/login"); return; }
      setUser({ id: session.user.id, email: session.user.email });
      const { data: profile } = await supabase.from('profiles').select('*, tenants(*, plan:plan_id(name, student_limit))').eq('id', session.user.id).single() as { data: { tenant_id: string; role: string; tenants: { workspace_name: string; status?: string; trial_end: string | null; subscription_end: string | null; extra_students: number | null; plan: { name: string; student_limit: number } | null } | null } | null };
      if (!profile) {
        await supabase.auth.signOut();
        router.push("/login");
        return;
      }
      if (profile.role === 'PARENT') {
        router.push("/ortu");
        return;
      }
      setRole(profile.role);
      setTenantStatus(profile.tenants?.status ?? "");
      if (profile.tenants && profile.role !== 'ADMIN') setTenantSub(getSubscriptionInfo({ ...profile.tenants, status: profile.tenants.status || '' }));
      if (profile.role === 'ADMIN' && pathname === '/dashboard') router.push('/dashboard/admin');
      if (profile.role !== 'ADMIN' && profile.tenant_id) {
        fetchNotifs(profile.tenant_id, session.user.id);
        const { data: studs } = await supabase.from('students').select('id, name').eq('tenant_id', profile.tenant_id).limit(20) as { data: { id: string; name: string }[] | null };
        setDynamicCmdItems((studs ?? []).map(s=>({ label: s.name, href: `/dashboard/students`, keywords: s.name })));
      }
      setLoading(false);
    };
    checkSession();
  }, [router, pathname, fetchNotifs]);
  useEffect(() => {
    if (!user || role === 'ADMIN') return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', user.id).single() as { data: { tenant_id: string } | null };
      if (profile?.tenant_id) {
        channel = supabase.channel(`rk-${profile.tenant_id}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'students', filter: `tenant_id=eq.${profile.tenant_id}` }, () => { fetchNotifs(profile.tenant_id, user.id); })
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'fees', filter: `tenant_id=eq.${profile.tenant_id}` }, () => { fetchNotifs(profile.tenant_id, user.id); })
          .subscribe();
      }
    })();
    return () => { if (channel) supabase.removeChannel(channel); };
  }, [user, role, fetchNotifs]);
  const markNotifsRead = () => {
    setNotifError("");
    if (!user || !notifTenantId) {
      setNotifError('Notifikasi belum siap. Coba lagi sebentar.');
      return;
    }
    try {
      const key = 'leskita:notifs:' + user.id + ':' + notifTenantId;
      saveReadNotifications(localStorage, key, notifs.map(n => n.id + ':' + n.title + ':' + n.desc));
      setNotifs([]); setNotifCount(0); setNotifOpen(false);
    } catch {
      setNotifError('Status dibaca gagal disimpan. Periksa izin penyimpanan situs di browser, lalu coba lagi.');
    }
  };
  const handleLogout = async () => { await supabase.auth.signOut(); router.push("/login"); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k') { e.preventDefault(); setCmdOpen(v=>!v); } };
    window.addEventListener('keydown', onKey); return ()=>window.removeEventListener('keydown', onKey);
  }, []);
  if (loading) return <div className="flex h-screen items-center justify-center bg-surface"><div className="flex flex-col items-center gap-4 animate-fade-in-up"><img src="/logo-icon.svg" alt="LesKita" className="w-12 h-12 rounded-2xl shadow-xl" /><div className="flex gap-1.5"><div className="w-2 h-2 rounded-full bg-brand-400 animate-bounce" /><div className="w-2 h-2 rounded-full bg-brand-400 animate-bounce" style={{animationDelay:'150ms'}} /><div className="w-2 h-2 rounded-full bg-brand-400 animate-bounce" style={{animationDelay:'300ms'}} /></div></div></div>;
  const teacherMenuItems = [
    { icon: "ti-layout-dashboard", label: "Home", href: "/dashboard" },
    { icon: "ti-users", label: "Siswa", href: "/dashboard/students" },
    { icon: "ti-category", label: "Kelas", href: "/dashboard/classes" },
    { icon: "ti-calendar", label: "Jadwal", href: "/dashboard/schedule" },
    { icon: "ti-clipboard-check", label: "Absensi", href: "/dashboard/attendance" },
    { icon: "ti-tag", label: "Tarif", href: "/dashboard/pricing" },
    { icon: "ti-file-analytics", label: "Laporan", href: "/dashboard/reports" },
    { icon: "ti-file-invoice", label: "Tagihan", href: "/dashboard/fees" },
    { icon: "ti-settings", label: "Akun", href: "/dashboard/settings" },
  ];
  const adminMenuItems = [
    { icon: "ti-layout-dashboard", label: "Overview", href: "/dashboard/admin" },
    { icon: "ti-chalkboard", label: "Guru", href: "/dashboard/admin/teachers" },
    { icon: "ti-package", label: "Paket", href: "/dashboard/admin/plans" },
    { icon: "ti-history", label: "Audit", href: "/dashboard/admin/audit" },
  ];
  const activeMenuItems = role === 'ADMIN' ? adminMenuItems : teacherMenuItems;
  return (
    <div className="flex flex-col md:flex-row h-screen bg-surface font-sans text-[14px]">
      <aside className="hidden md:flex w-[260px] shrink-0 bg-slate-950 flex-col h-screen overflow-y-auto relative z-20">
        <div className="px-6 py-8 flex items-center gap-3"><img src="/logo-icon.svg" alt="LesKita" className="w-10 h-10 rounded-xl shrink-0" /><div><div className="text-xl font-bold text-white tracking-tight">LesKita</div><div className="text-xs text-brand-300/80 font-medium tracking-wide">{role === 'ADMIN' ? 'SUPER ADMIN' : 'PANEL GURU'}</div></div></div>
        <nav className="px-4 py-2 flex-1 flex flex-col gap-1.5"><div className="text-[11px] font-semibold text-slate-500 tracking-wider uppercase px-2 mb-2 mt-4">Menu</div>{activeMenuItems.map((item) => {
          const isActive = pathname === item.href;
          return <Link key={item.href} href={item.href} className={`flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-[14px] font-medium transition-all group relative overflow-hidden ${isActive ? 'text-white bg-white/10' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}>{isActive && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-brand-500 rounded-r-full" />}<i className={`ti ${item.icon} text-[20px] ${isActive ? 'text-brand-400' : 'group-hover:scale-110'}`} /><span className="truncate">{item.label}</span></Link>;
        })}</nav>
        <div className="p-4 mt-auto"><div className="bg-white/5 rounded-2xl p-4 border border-white/10 flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-gradient-to-br from-slate-700 to-slate-800 flex items-center justify-center text-[15px] font-bold text-white border border-white/10">{user?.email?.charAt(0).toUpperCase() || 'U'}</div><div className="flex flex-col min-w-0 flex-1"><div className="text-[13px] text-white font-semibold truncate">{user?.email?.split('@')[0] || 'User'}</div><div className="text-[11px] text-slate-400 truncate">{user?.email}</div></div></div></div>
      </aside>
      <nav className="md:hidden fixed bottom-0 left-0 w-full bg-white border-t border-slate-200 flex items-center justify-around px-2 pb-safe pt-1.5 z-50 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        {role === 'ADMIN' ? (
          adminMenuItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} className={`flex flex-col items-center justify-center w-full py-2 gap-1 rounded-xl ${isActive ? 'text-brand-600' : 'text-slate-500 hover:text-slate-700'}`}>
                <i className={`ti ${item.icon} text-[22px]`} />
                <span className="text-[11px] font-semibold">{item.label}</span>
              </Link>
            );
          })
        ) : (
          <>
            {[
              { icon: "ti-layout-dashboard", label: "Home", href: "/dashboard" },
              { icon: "ti-users", label: "Siswa", href: "/dashboard/students" },
              { icon: "ti-calendar", label: "Jadwal", href: "/dashboard/schedule" },
              { icon: "ti-file-invoice", label: "Tagihan", href: "/dashboard/fees" },
            ].map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} className={`flex flex-col items-center justify-center w-full py-2 gap-1 rounded-xl ${isActive ? 'text-brand-600' : 'text-slate-500 hover:text-slate-700'}`}>
                  <i className={`ti ${item.icon} text-[22px]`} />
                  <span className="text-[11px] font-semibold">{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={`flex flex-col items-center justify-center w-full py-2 gap-1 rounded-xl ${
                mobileMenuOpen || ['/dashboard/classes', '/dashboard/attendance', '/dashboard/pricing', '/dashboard/reports', '/dashboard/settings'].includes(pathname)
                  ? 'text-brand-600'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <i className={`ti ${mobileMenuOpen ? 'ti-x' : 'ti-apps'} text-[22px]`} />
              <span className="text-[11px] font-semibold">Menu</span>
            </button>
          </>
        )}
      </nav>
      {mobileMenuOpen && role !== 'ADMIN' && (
        <div className="md:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setMobileMenuOpen(false)}>
          <div className="w-full max-w-sm bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 animate-fade-in-up" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <span className="text-base font-bold text-slate-900">Semua Menu</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
                <i className="ti ti-x text-lg" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {teacherMenuItems.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border transition-colors ${
                      isActive
                        ? 'bg-brand-50 border-brand-200 text-brand-700'
                        : 'bg-slate-50/70 border-slate-100 text-slate-700 hover:bg-brand-50/50'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isActive ? 'bg-brand-600 text-white' : 'bg-white text-brand-600 border border-slate-100'}`}>
                      <i className={`ti ${item.icon} text-xl`} />
                    </div>
                    <span className="text-xs font-semibold text-center">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <div className="flex-1 flex flex-col overflow-hidden h-screen min-w-0 bg-surface">
        <header className="h-[64px] md:h-[76px] bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center px-4 md:px-8 gap-4 md:gap-6 shrink-0 sticky top-0 z-30">
          <div className="flex md:hidden items-center gap-2 mr-auto"><img src="/logo-icon.svg" alt="LesKita" className="w-8 h-8 rounded-lg" /><div className="text-lg font-bold text-slate-800 tracking-tight">LesKita</div></div>
          <button onClick={()=>setCmdOpen(true)} className="hidden md:flex items-center gap-3 bg-slate-100 hover:bg-slate-200/70 border border-transparent focus-within:bg-white focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10 rounded-xl py-2.5 px-4 flex-1 max-w-[400px] text-left transition-all"><i className="ti ti-search text-[18px] text-slate-400" /><span className="text-[14px] text-slate-400 font-medium">Cari siswa, tagihan...</span><span className="ml-auto hidden sm:flex items-center gap-1 opacity-50"><kbd className="text-[10px] px-1.5 py-0.5 rounded-md border border-slate-300 bg-white">Ctrl</kbd><kbd className="text-[10px] px-1.5 py-0.5 rounded-md border border-slate-300 bg-white">K</kbd></span></button>
          <div className="ml-auto flex items-center gap-1 md:gap-3">
            {role !== 'ADMIN' && tenantSub && (
              <Link
                href="/dashboard/settings?tab=billing"
                title="Kelola langganan"
                className={`hidden md:flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                  tenantSub.isExpired
                    ? 'bg-danger-50 border-danger-200 text-danger-700 hover:bg-danger-100'
                    : tenantSub.isExpiringSoon
                      ? 'bg-warning-50 border-warning-200 text-warning-700 hover:bg-warning-100'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <i className={`ti ${tenantSub.isExpired ? 'ti-lock' : 'ti-rosette'} text-base`} />
                <span className="truncate max-w-[150px]">{tenantSub.isTrial ? 'Trial' : tenantSub.planName}</span>
                <span className="opacity-40">·</span>
                <span className="whitespace-nowrap">
                  {tenantSub.hasEnd ? formatSubscriptionDate(tenantSub.rawEnd) : 'tanpa batas'}
                </span>
              </Link>
            )}
            <Link href="/ortu" className="hidden md:flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"><i className="ti ti-users" />Portal Orang Tua</Link>
            <PwaInstallButton variant="icon" />
            <div className="relative">
              <button onClick={()=>setNotifOpen(v=>!v)} className="w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 relative"><i className="ti ti-bell text-[22px]" />{notifCount > 0 && <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-danger-500 border-2 border-white rounded-full" />}</button>
              {notifOpen && (
                <div className="fixed inset-x-4 top-[72px] md:absolute md:inset-x-auto md:right-0 md:top-12 md:w-80 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50"><span className="text-sm font-bold text-slate-800">Notifikasi</span><button onClick={markNotifsRead} className="text-xs font-bold text-brand-600">Tandai dibaca</button></div>
                  {notifError && <p role="alert" className="px-4 py-2 text-xs text-danger-600">{notifError}</p>}
                  <div className="max-h-80 overflow-y-auto">
                    {notifs.length===0 ? <p className="text-sm text-slate-500 text-center py-10">Tidak ada notifikasi.</p> : notifs.map(n=>(
                      <div key={n.id} className="px-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50">
                        <div className="text-sm font-bold text-slate-800 truncate">{n.title}</div><div className="text-xs text-slate-500">{n.desc}</div><div className="text-[11px] text-slate-400 mt-1">{dayjs(n.time).format('DD MMM HH:mm')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="hidden md:block w-[1px] h-6 bg-slate-200 mx-1" />
            <button onClick={handleLogout} className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-danger-600 hover:bg-danger-50"><i className="ti ti-logout text-lg" />Keluar</button>
            <button onClick={handleLogout} className="flex md:hidden w-8 h-8 rounded-full bg-slate-200 items-center justify-center text-[13px] font-bold text-slate-600 border border-slate-300 ml-1">{user?.email?.charAt(0).toUpperCase() || 'U'}</button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-4 pb-24 md:p-8 md:pb-8">
          <div className="max-w-7xl mx-auto">
            {role !== 'ADMIN' && tenantStatus === 'SUSPENDED' && (
              <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-5 py-4 text-danger-800">
                <div className="flex items-start gap-3">
                  <i className="ti ti-lock text-xl text-danger-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold">Akun dalam mode baca saja</div>
                    <p className="text-sm text-danger-700 mt-0.5">Masa coba telah berakhir. Data Anda tetap tersimpan, tetapi penambahan dan perubahan data dinonaktifkan.</p>
                  </div>
                </div>
                <a href={WHATSAPP_URL} className="shrink-0 rounded-xl bg-danger-600 hover:bg-danger-700 px-4 py-2 text-sm font-semibold text-white text-center transition-colors">
                  Aktifkan via WhatsApp
                </a>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
      <CommandPalette dynamicItems={dynamicCmdItems} open={cmdOpen} onClose={()=>setCmdOpen(false)} />
      {notifOpen && <div className="fixed inset-0 z-10" onClick={()=>setNotifOpen(false)} />}
    </div>
  );
}
