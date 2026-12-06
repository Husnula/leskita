"use client";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useFeedback } from "@/components/UiFeedback";
import { WHATSAPP_URL } from "@/lib/constants";
import { getSubscriptionInfo, getQuotaInfo, formatSubscriptionDate, formatDaysLeft, type SubscriptionInfo, type QuotaInfo } from "@/lib/subscription";
import { formatRupiah } from "@/lib/format";
const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400";
const inputDisabledClass = "w-full px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 cursor-not-allowed font-medium";
const areaClass = inputClass + " min-h-[90px]";
type Tab = "profile" | "workspace" | "payment" | "billing";
const tabs: { id: Tab; icon: string; label: string }[] = [
  { id: "profile", icon: "ti-user", label: "Profil Akun" },
  { id: "workspace", icon: "ti-building", label: "Detail Workspace" },
  { id: "payment", icon: "ti-receipt", label: "Pembayaran & WA" },
  { id: "billing", icon: "ti-credit-card", label: "Paket Langganan" },
];
export default function SettingsPage() {
  const { toast } = useFeedback();
  const [activeTab, setActiveTab] = useState<Tab>("profile");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [profileData, setProfileData] = useState({ name: "", avatar_url: "" });
  const [tenantData, setTenantData] = useState({ workspace_name: "" });
  const [billing, setBilling] = useState<{ sub: SubscriptionInfo; quota: QuotaInfo; planPrice: number } | null>(null);
  const [settingsData, setSettingsData] = useState({ phone: "", payment_instructions: "", default_fee_amount: "", default_due_day: "10", whatsapp_template: "", prorate_first_month: false, bank_name: "", bank_account_number: "", bank_account_name: "", payment_whatsapp: "" });
  const fetchSettings = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      setUserId(session.user.id);
      setEmail(session.user.email || "");
      const { data: profile } = await supabase.from('profiles').select('*, tenants(*, plan:plan_id(name, student_limit, monthly_price))').eq('id', session.user.id).single() as { data: { tenant_id: string; name: string | null; avatar_url?: string | null; tenants: ({ workspace_name: string; status: string; trial_end: string | null; subscription_end: string | null; extra_students: number | null; plan: { name: string; student_limit: number; monthly_price: number | null } | null }) | null } | null };
      if (profile) {
        setTenantId(profile.tenant_id);
        setProfileData({ name: profile.name || "", avatar_url: (profile as any).avatar_url || "" });
        if (profile.tenants) setTenantData({ workspace_name: profile.tenants.workspace_name || "" });
        if (profile.tenants) {
          const sub = getSubscriptionInfo(profile.tenants);
          const { count: totalStudents } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('tenant_id', profile.tenant_id);
          setBilling({ sub, quota: getQuotaInfo(totalStudents ?? 0, sub.quotaLimit), planPrice: Number(profile.tenants.plan?.monthly_price) || 0 });
        }
        const { data: ts } = await supabase.from('teacher_settings').select('*').eq('tenant_id', profile.tenant_id).maybeSingle() as { data: { phone: string | null; payment_instructions: string | null; default_fee_amount: number | null; default_due_day: number | null; whatsapp_template: string | null; prorate_first_month: boolean | null; bank_name?: string | null; bank_account_number?: string | null; bank_account_name?: string | null; payment_whatsapp?: string | null } | null };
        if (ts) setSettingsData({ phone: ts.phone ?? "", payment_instructions: ts.payment_instructions ?? "", default_fee_amount: ts.default_fee_amount != null ? String(ts.default_fee_amount) : "", default_due_day: ts.default_due_day != null ? String(ts.default_due_day) : "10", whatsapp_template: ts.whatsapp_template ?? "", prorate_first_month: Boolean(ts.prorate_first_month), bank_name: ts.bank_name ?? "", bank_account_number: ts.bank_account_number ?? "", bank_account_name: ts.bank_account_name ?? "", payment_whatsapp: ts.payment_whatsapp ?? "" });
      }
    } catch (e) { console.error(e); } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchSettings(); }, [fetchSettings]);
  // Dukung deep-link dari pill header: /dashboard/settings?tab=billing
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "profile" || tab === "workspace" || tab === "payment" || tab === "billing") setActiveTab(tab);
  }, []);
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 800 * 1024) return toast("Maksimal 800KB.", "error");
    if (!["image/jpeg","image/png","image/gif","image/webp"].includes(file.type)) return toast("Format harus JPG/PNG/GIF/WEBP.", "error");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${userId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
      const avatarUrl = urlData.publicUrl;
      const { error: updErr } = await supabase.from('profiles').update({ avatar_url: avatarUrl } as never).eq('id', userId);
      if (updErr) throw updErr;
      setProfileData(prev => ({ ...prev, avatar_url: avatarUrl }));
      toast("Foto profil diperbarui!", "success");
    } catch (err: unknown) { toast("Gagal upload: " + (err as Error).message, "error"); } finally { setUploading(false); }
  };
  const saveSettings = async () => {
    setSaving(true);
    try {
      if (activeTab === "profile") {
        const { error } = await supabase.from('profiles').update({ name: profileData.name } as never).eq('id', userId);
        if (error) throw error;
        toast("Profil diperbarui!", "success");
      }
      if (activeTab === "workspace" && tenantId) {
        const { error } = await supabase.from('tenants').update({ workspace_name: tenantData.workspace_name } as never).eq('id', tenantId);
        if (error) throw error;
        toast("Workspace diperbarui!", "success");
      }
      if (activeTab === "payment" && tenantId) {
        const payload: Record<string, unknown> = { tenant_id: tenantId, teacher_name: profileData.name || "Guru", workspace_name: tenantData.workspace_name || "Workspace", phone: settingsData.phone || null, payment_instructions: settingsData.payment_instructions || null, default_fee_amount: settingsData.default_fee_amount ? Number(settingsData.default_fee_amount) : null, default_due_day: Number(settingsData.default_due_day) || 10, whatsapp_template: settingsData.whatsapp_template || null, prorate_first_month: Boolean(settingsData.prorate_first_month), bank_name: settingsData.bank_name || null, bank_account_number: settingsData.bank_account_number || null, bank_account_name: settingsData.bank_account_name || null, payment_whatsapp: settingsData.payment_whatsapp || null };
        const { data: existing } = await supabase.from('teacher_settings').select('id').eq('tenant_id', tenantId).maybeSingle() as { data: { id: string } | null };
        const write = async (data: Record<string, unknown>) => existing
          ? supabase.from('teacher_settings').update(data as never).eq('tenant_id', tenantId)
          : supabase.from('teacher_settings').insert(data as never);

        const { error } = await write(payload);
        if (error) {
          // Kolom baru hanya ada setelah migrasinya dijalankan.
          const fallback = { ...payload };
          if (error.message.includes("prorate_first_month")) {
            if (settingsData.prorate_first_month) throw new Error("Jalankan migrasi 011_faseC_billing.sql untuk mengaktifkan prorata.");
            delete fallback.prorate_first_month;
          } else if (error.message.includes("bank_") || error.message.includes("payment_whatsapp")) {
            delete fallback.bank_name;
            delete fallback.bank_account_number;
            delete fallback.bank_account_name;
            delete fallback.payment_whatsapp;
          } else {
            throw error;
          }
          const retry = await write(fallback);
          if (retry.error) throw retry.error;
        }
        toast("Pengaturan pembayaran & WA disimpan!", "success");
      }
    } catch (err: unknown) { toast("Gagal: " + (err as Error).message, "error"); } finally { setSaving(false); }
  };
  if (loading) return <div className="flex h-[400px] flex-col items-center justify-center gap-3"><i className="ti ti-loader-2 text-4xl animate-spin text-brand-500" /><p className="text-sm text-slate-500">Memuat...</p></div>;
  return (
    <div className="space-y-6 animate-fade-in-up max-w-5xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div><h1 className="text-2xl font-bold text-slate-900 tracking-tight">Pengaturan</h1><p className="text-sm text-slate-500 mt-1">Kelola preferensi akun guru.</p></div>
        <button onClick={saveSettings} disabled={saving || activeTab === 'billing'} className="w-full sm:w-auto px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"><i className={`ti ${saving ? 'ti-loader-2 animate-spin' : 'ti-device-floppy'} text-lg`} />{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
      </div>
      <div className="flex flex-col md:flex-row gap-6">
        <div className="flex flex-col gap-2 w-full md:w-64 shrink-0 bg-white p-3 rounded-3xl border border-slate-100 shadow-sm h-fit">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold text-left ${activeTab === tab.id ? 'bg-brand-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
              <i className={`ti ${tab.icon} text-lg`} />{tab.label}
            </button>
          ))}
        </div>
        <div className="flex-1 bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden min-h-[400px]">
          {activeTab === 'profile' && (
            <div className="flex flex-col h-full">
              <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50"><h3 className="text-lg font-bold text-slate-800">Profil Akun</h3><p className="text-sm text-slate-500">Informasi login & foto profil (bucket avatars).</p></div>
              <div className="p-6 sm:p-8 flex flex-col gap-6">
                <div className="flex items-center gap-5">
                  {profileData.avatar_url ? <img src={profileData.avatar_url} alt="avatar" className="w-20 h-20 rounded-2xl object-cover border border-slate-200" /> : <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-3xl">{profileData.name ? profileData.name.charAt(0).toUpperCase() : (email ? email.charAt(0).toUpperCase() : 'U')}</div>}
                  <div>
                    <label className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer inline-flex items-center gap-2">
                      {uploading ? <i className="ti ti-loader-2 animate-spin" /> : <i className="ti ti-photo" />}
                      {uploading ? "Mengupload..." : "Ubah Foto Profil"}
                      <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={uploading} />
                    </label>
                    <p className="text-[11px] text-slate-400 mt-2">JPG/PNG/GIF/WEBP, maks 800KB. Public bucket avatars.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Nama Lengkap</label><input type="text" value={profileData.name} onChange={e=>setProfileData({ ...profileData, name: e.target.value })} className={inputClass} placeholder="Nama lengkap" /></div>
                  <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Alamat Email</label><input type="email" value={email} disabled className={inputDisabledClass} /><span className="text-[11px] text-slate-400">Email terhubung otentikasi.</span></div>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'workspace' && (
            <div className="flex flex-col h-full">
              <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50"><h3 className="text-lg font-bold text-slate-800">Detail Akun Les</h3><p className="text-sm text-slate-500">Informasi akun guru les.</p></div>
              <div className="p-6 sm:p-8 flex flex-col gap-6">
                <div className="flex flex-col gap-2 max-w-lg"><label className="text-sm font-semibold text-slate-700">Nama Akun / Tempat Les</label><input type="text" value={tenantData.workspace_name} onChange={e=>setTenantData({ workspace_name: e.target.value })} className={inputClass} placeholder="LesKita Academy" /></div>
                <div className="flex flex-col gap-2 max-w-lg"><label className="text-sm font-semibold text-slate-700">ID Workspace</label><div className="relative"><i className="ti ti-fingerprint absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg pointer-events-none" /><input type="text" value={tenantId} disabled className={`${inputDisabledClass} pl-10 font-mono text-xs`} /></div><span className="text-[11px] text-slate-400">Identifier unik tenant.</span></div>
              </div>
            </div>
          )}
          {activeTab === 'payment' && (
            <div className="flex flex-col h-full">
              <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50"><label className="flex items-start gap-3 rounded-xl border border-slate-200 p-4"><input type="checkbox" checked={settingsData.prorate_first_month} onChange={e=>setSettingsData({...settingsData,prorate_first_month:e.target.checked})} /><span className="text-sm text-slate-700">Prorata bulan pertama<span className="block text-xs text-slate-500">Tagihan bulanan baru dihitung dari tanggal mulai belajar sampai akhir bulan. Isi tanggal mulai di menu Siswa.</span></span></label><h3 className="text-lg font-bold text-slate-800">Pembayaran & WA</h3><p className="text-sm text-slate-500">Instruksi bayar, default tagihan, template WA.</p></div>
              <div className="p-6 sm:p-8 flex flex-col gap-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-2xl">
                  <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">No. HP Guru</label><input value={settingsData.phone} onChange={e=>setSettingsData({ ...settingsData, phone: e.target.value })} className={inputClass} placeholder="0812xxxx" /></div>
                  <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Default Tarif (Rp)</label><input type="number" value={settingsData.default_fee_amount} onChange={e=>setSettingsData({ ...settingsData, default_fee_amount: e.target.value })} className={inputClass} min={0} /></div>
                  <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Jatuh Tempo Default (tgl)</label><input type="number" value={settingsData.default_due_day} onChange={e=>setSettingsData({ ...settingsData, default_due_day: e.target.value })} className={inputClass} min={1} max={28} /></div>
                </div>
                <div className="max-w-2xl rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-building-bank text-brand-600" />Rekening untuk Portal Orang Tua</h4>
                  <p className="text-xs text-slate-500 mt-1">Tampil di menu Tagihan portal wali, lengkap dengan tombol salin.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-4">
                    <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Nama Bank</label><input value={settingsData.bank_name} onChange={e=>setSettingsData({ ...settingsData, bank_name: e.target.value })} className={inputClass} placeholder="BCA / BRI / Mandiri" /></div>
                    <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Nomor Rekening</label><input value={settingsData.bank_account_number} onChange={e=>setSettingsData({ ...settingsData, bank_account_number: e.target.value.replace(/[^0-9-]/g, "") })} className={inputClass} placeholder="1234567890" inputMode="numeric" /></div>
                    <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Atas Nama</label><input value={settingsData.bank_account_name} onChange={e=>setSettingsData({ ...settingsData, bank_account_name: e.target.value })} className={inputClass} placeholder="Nama pemilik rekening" /></div>
                    <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">WhatsApp Pembayaran</label><input value={settingsData.payment_whatsapp} onChange={e=>setSettingsData({ ...settingsData, payment_whatsapp: e.target.value })} className={inputClass} placeholder="0812xxxx (opsional)" /></div>
                  </div>
                </div>
                <div className="flex flex-col gap-2 max-w-2xl"><label className="text-sm font-semibold text-slate-700">Instruksi Pembayaran</label><textarea value={settingsData.payment_instructions} onChange={e=>setSettingsData({ ...settingsData, payment_instructions: e.target.value })} className={areaClass} placeholder="Transfer BCA 123..." /></div>
                <div className="flex flex-col gap-2 max-w-2xl"><label className="text-sm font-semibold text-slate-700">Template WA Tagihan</label><textarea value={settingsData.whatsapp_template} onChange={e=>setSettingsData({ ...settingsData, whatsapp_template: e.target.value })} className={areaClass} placeholder="Halo {{parent}}, tagihan {{student}} periode {{period}} sebesar {{amount}} jatuh tempo {{due_date}}. {{payment_instructions}}" /><span className="text-[11px] text-slate-400">Placeholder: {"{{student}} {{parent}} {{period}} {{amount}} {{due_date}} {{payment_instructions}}"}</span></div>
              </div>
            </div>
          )}
          {activeTab === 'billing' && (
            <div className="flex flex-col h-full">
              <div className="p-6 sm:p-8 border-b border-slate-100 bg-slate-50/50"><h3 className="text-lg font-bold text-slate-800">Langganan</h3><p className="text-sm text-slate-500">Paket aktif, masa berlaku, dan pemakaian kuota siswa.</p></div>
              {!billing ? (
                <div className="flex-1 flex items-center justify-center p-10 text-sm text-slate-500">Memuat data langganan...</div>
              ) : (
                <div className="p-6 sm:p-8 flex flex-col gap-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                      billing.sub.isExpired ? 'bg-danger-100 text-danger-700' : billing.sub.isExpiringSoon ? 'bg-warning-100 text-warning-700' : 'bg-success-100 text-success-700'
                    }`}>
                      <i className={`ti ${billing.sub.isExpired ? 'ti-lock' : billing.sub.isExpiringSoon ? 'ti-clock-hour-4' : 'ti-circle-check'}`} />
                      {billing.sub.isExpired ? 'Mode baca saja' : billing.sub.inGrace ? 'Masa tenggang' : billing.sub.isExpiringSoon ? 'Segera berakhir' : 'Aktif'}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {billing.sub.isTrial ? 'Paket Trial' : 'Paket berbayar'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Paket</div>
                      <div className="text-xl font-black text-slate-800 mt-1">{billing.sub.planName}</div>
                      <div className="text-xs text-slate-500 mt-1">
                        {billing.sub.planLimit} siswa{billing.sub.extraStudents > 0 ? ` + ${billing.sub.extraStudents} tambahan` : ''}
                      </div>
                      {!billing.sub.isTrial && billing.planPrice > 0 && (
                        <div className="text-xs font-semibold text-brand-700 mt-1">{formatRupiah(billing.planPrice)} / bulan</div>
                      )}
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                        {billing.sub.isTrial ? 'Trial berakhir' : 'Berlaku sampai'}
                      </div>
                      <div className="text-xl font-black text-slate-800 mt-1">
                        {billing.sub.hasEnd ? formatSubscriptionDate(billing.sub.rawEnd) : 'Tanpa batas'}
                      </div>
                      <div className={`text-xs mt-1 font-semibold ${billing.sub.isExpired ? 'text-danger-600' : billing.sub.isExpiringSoon ? 'text-warning-600' : 'text-slate-500'}`}>
                        {!billing.sub.hasEnd
                          ? 'Hubungi admin bila perlu batas waktu'
                          : billing.sub.inGrace
                            ? `masa tenggang ${billing.sub.graceDaysLeft} hari lagi`
                            : formatDaysLeft(billing.sub.daysLeft)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Kuota siswa</div>
                      <div className="text-xs font-bold text-slate-700">{billing.quota.used} / {billing.quota.limit}</div>
                    </div>
                    <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${billing.quota.isFull ? 'bg-danger-500' : billing.quota.isNearlyFull ? 'bg-warning-500' : 'bg-brand-500'}`}
                        style={{ width: `${billing.quota.percent}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      Sisa {billing.quota.remaining} slot. Siswa yang sudah nonaktif <strong className="text-slate-700">tetap dihitung</strong> karena data mereka masih tersimpan.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4">
                    <div>
                      <div className="text-sm font-bold text-brand-900">
                        {billing.sub.isExpired ? 'Aktifkan kembali akun Anda' : 'Perlu perpanjang atau tambah kuota?'}
                      </div>
                      <p className="text-xs text-brand-700/80 mt-0.5">
                        Admin akan mengaktifkan paket dan menyesuaikan tanggal berakhir setelah pembayaran.
                      </p>
                    </div>
                    <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors">
                      <i className="ti ti-brand-whatsapp text-lg" />
                      Hubungi Admin
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
