"use client";

import { useCallback, useEffect, useState } from "react";
import type { PortalData } from "@/lib/parent-portal";
import { normalizeAccessCode } from "@/lib/students";
import { HomeTab } from "@/components/parent/HomeTab";
import { BillsTab } from "@/components/parent/BillsTab";
import { ReportsTab } from "@/components/parent/ReportsTab";
import { ScheduleTab } from "@/components/parent/ScheduleTab";
import { AccountTab } from "@/components/parent/AccountTab";
import { PwaInstallButton } from "@/components/PwaProvider";

type Tab = "home" | "bills" | "reports" | "schedule" | "account";

const STORAGE_KEY = "leskita-portal-code";

const NAV: { id: Tab; icon: string; label: string }[] = [
  { id: "home", icon: "ti-home", label: "Beranda" },
  { id: "bills", icon: "ti-file-invoice", label: "Tagihan" },
  { id: "reports", icon: "ti-file-analytics", label: "Laporan" },
  { id: "schedule", icon: "ti-calendar", label: "Jadwal" },
  { id: "account", icon: "ti-user-circle", label: "Akun" },
];

async function fetchPortal(code: string): Promise<{ ok: true; data: PortalData } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/parent/portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      return { ok: false, message: json.message || "Kode tidak ditemukan." };
    }
    return { ok: true, data: json as PortalData };
  } catch {
    return { ok: false, message: "Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi." };
  }
}

export default function ParentPortal() {
  const [code, setCode] = useState("");
  const [data, setData] = useState<PortalData | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const restore = useCallback(async () => {
    let stored = "";
    try { stored = sessionStorage.getItem(STORAGE_KEY) ?? ""; } catch { /* mode privat */ }
    if (!stored) { setLoading(false); return; }
    setCode(stored);
    const result = await fetchPortal(stored);
    if (result.ok) setData(result.data);
    else {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* abaikan */ }
    }
    setLoading(false);
  }, []);

  // Restore kode dari sessionStorage saat mount (sumber eksternal, bukan render).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { restore(); }, [restore]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    const normalized = normalizeAccessCode(code);
    if (!normalized) return setError("Masukkan kode portal dari guru.");
    setSubmitting(true);
    setError(null);
    const result = await fetchPortal(normalized);
    if (!result.ok) {
      setData(null);
      setError(result.message);
    } else {
      setCode(normalized);
      setData(result.data);
      setTab("home");
      try { sessionStorage.setItem(STORAGE_KEY, normalized); } catch { /* abaikan */ }
    }
    setSubmitting(false);
  };

  const refresh = useCallback(async () => {
    if (!code) return;
    setRefreshing(true);
    const result = await fetchPortal(code);
    if (result.ok) setData(result.data);
    setRefreshing(false);
  }, [code]);

  const logout = () => {
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* abaikan */ }
    setData(null);
    setCode("");
    setTab("home");
    setError(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3">
        <img src="/logo-icon.svg" alt="LesKita" className="w-12 h-12 rounded-2xl shadow-lg" />
        <i className="ti ti-loader-2 text-2xl animate-spin text-brand-600" />
        <p className="text-xs text-slate-500">Membuka portal...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-brand-50 via-surface to-surface flex flex-col">
        <div className="flex-1 flex items-center justify-center px-5 py-10">
          <div className="w-full max-w-sm">
            <div className="text-center mb-6">
              <img src="/logo-icon.svg" alt="LesKita" className="w-14 h-14 mx-auto rounded-2xl shadow-lg shadow-brand-600/20" />
              <h1 className="mt-4 text-2xl font-bold text-slate-900 tracking-tight">Portal Orang Tua</h1>
              <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">Masukkan kode dari guru untuk melihat tagihan, laporan, dan jadwal anak.</p>
            </div>

            <form onSubmit={login} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
              <label htmlFor="portal-code" className="text-xs font-bold text-slate-700">Kode Portal</label>
              <input
                id="portal-code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                maxLength={12}
                placeholder="LK-8F3K2A"
                className="mt-1.5 w-full px-4 py-3.5 rounded-xl bg-slate-50 border border-slate-200 text-base font-mono font-bold tracking-[0.2em] text-center uppercase text-slate-900 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition placeholder:text-slate-300"
              />
              <button
                type="submit"
                disabled={submitting}
                className="mt-3 w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting ? <i className="ti ti-loader-2 animate-spin text-lg" /> : <i className="ti ti-key text-base" />}
                {submitting ? "Memeriksa..." : "Masuk ke Portal"}
              </button>

              {error && <p className="mt-3 text-xs font-medium text-danger-600 bg-danger-50 border border-danger-200 rounded-xl p-3">{error}</p>}
            </form>

            <p className="text-center text-[11px] text-slate-400 mt-4 leading-relaxed">
              Kode terdiri dari 9 karakter, contoh <span className="font-mono font-bold text-slate-500">LK-8F3K2A</span>.<br />
              Belum punya kode? Minta ke guru via WhatsApp.
            </p>
          </div>
        </div>
        <p className="text-center text-[10px] text-slate-400 pb-6">LesKita · Portal Orang Tua</p>
      </div>
    );
  }

  const unpaidCount = data.summary.unpaidCount;

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-100">
        <div className="mx-auto max-w-md px-4 h-14 flex items-center gap-2.5">
          <img src="/logo-icon.svg" alt="LesKita" className="w-8 h-8 rounded-lg shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">Portal Orang Tua</p>
            <p className="text-sm font-bold text-slate-800 truncate leading-tight mt-0.5">{data.student.workspaceName || "LesKita"}</p>
          </div>
          <PwaInstallButton variant="icon" />
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            aria-label="Muat ulang data"
            className="w-9 h-9 rounded-full border border-slate-200 text-slate-600 flex items-center justify-center disabled:opacity-50"
          >
            <i className={`ti ${refreshing ? "ti-loader-2 animate-spin" : "ti-refresh"} text-base`} />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pt-4 pb-28">
        {tab === "home" && <HomeTab data={data} onGo={(next) => setTab(next)} />}
        {tab === "bills" && <BillsTab data={data} code={code} onRefresh={refresh} />}
        {tab === "reports" && <ReportsTab data={data} />}
        {tab === "schedule" && <ScheduleTab data={data} />}
        {tab === "account" && <AccountTab data={data} onLogout={logout} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-50 border-t border-slate-100 bg-white/95 backdrop-blur shadow-[0_-4px_20px_rgba(0,0,0,0.04)]">
        <div className="mx-auto max-w-md grid grid-cols-5 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {NAV.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-1 rounded-xl transition ${active ? "text-brand-700" : "text-slate-400 hover:text-slate-600"}`}
              >
                <span className={`relative w-10 h-6 rounded-full flex items-center justify-center transition ${active ? "bg-brand-50" : ""}`}>
                  <i className={`ti ${item.icon} text-xl`} />
                  {item.id === "bills" && unpaidCount > 0 && (
                    <span className="absolute -top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-danger-500 text-white text-[9px] font-bold flex items-center justify-center border-2 border-white">
                      {unpaidCount > 9 ? "9+" : unpaidCount}
                    </span>
                  )}
                </span>
                <span className="text-[10px] font-bold leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
