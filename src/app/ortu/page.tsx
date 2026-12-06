"use client";
import { useState } from "react";
import dayjs from "dayjs";
import { formatRupiah } from "@/lib/format";
import { formatJenjang, normalizeAccessCode } from "@/lib/students";

type PortalFee = { id: string; period: string; amount: number; status: string; due_date: string; invoice_no: string | null };
type PortalReport = { id: string; material: string; progress: string; score: number | null; published_at: string | null };
type PortalSession = { id: string; subject: string; start_at: string; status: string };
type PortalData = {
  student: {
    id: string;
    name: string;
    grade: string | null;
    education_level: string | null;
    status: string;
    access_code: string | null;
    workspace_name: string;
  };
  subjects: string[];
  fees: PortalFee[];
  reports: PortalReport[];
  sessions: PortalSession[];
};

export default function ParentPortal() {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PortalData | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeAccessCode(code);
    if (!normalized) {
      setError("Masukkan kode portal dari guru.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/parent/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: normalized }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResult(null);
        setError(data.message || "Kode tidak ditemukan.");
        return;
      }
      setResult(data as PortalData);
      setCode(normalized);
    } catch {
      setResult(null);
      setError("Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setResult(null);
    setCode("");
    setError(null);
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center p-4 md:p-8">
      <div className="w-full max-w-3xl space-y-6">
        {!result ? (
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6">
              <img src="/logo-horizontal.svg" alt="LesKita" className="h-9 w-auto" />
              <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-brand-50 text-brand-700">Portal Orang Tua</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Cek tagihan &amp; laporan anak</h1>
            <p className="text-sm text-slate-500 mt-1">Masukkan kode portal dari guru. Tidak perlu email.</p>
            <form onSubmit={handleLookup} className="mt-6 flex flex-col sm:flex-row gap-3">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                inputMode="text"
                maxLength={12}
                aria-label="Kode portal"
                placeholder="LK-8F3K2A"
                className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-base sm:text-sm font-mono font-bold tracking-[0.2em] text-center sm:text-left uppercase focus:bg-white focus:border-brand-500 outline-none"
              />
              <button type="submit" disabled={loading} className="px-6 py-3 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {loading ? <i className="ti ti-loader-2 animate-spin" /> : <i className="ti ti-key" />}Masuk
              </button>
            </form>
            <p className="text-xs text-slate-400 mt-3">
              Kode terdiri dari 9 karakter, contoh <span className="font-mono font-bold text-slate-500">LK-8F3K2A</span>. Minta kode ke guru lewat WhatsApp bila belum punya.
            </p>
            {error && <p className="text-sm text-danger-600 font-medium mt-4 bg-danger-50 border border-danger-200 rounded-xl p-3">{error}</p>}
          </div>
        ) : (
          <div className="space-y-6 animate-fade-in-up">
            <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
              <div className="flex items-center gap-3">
                <img src="/logo-horizontal.svg" alt="LesKita" className="h-9 w-auto" />
                <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-brand-50 text-brand-700">Portal Orang Tua</span>
                <button onClick={logout} type="button" title="Ganti kode" className="w-8 h-8 rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 flex items-center justify-center">
                  <i className="ti ti-logout text-base" />
                </button>
              </div>
              <div className="mt-5 flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 flex items-center justify-center text-brand-700 font-bold text-lg shrink-0">
                  {result.student.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900 tracking-tight">{result.student.name}</h1>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${result.student.status === "ACTIVE" ? "bg-success-50 text-success-700" : "bg-slate-100 text-slate-600"}`}>
                      {result.student.status === "ACTIVE" ? "Aktif" : "Tidak Aktif"}
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 mt-1">
                    {formatJenjang(result.student.education_level, result.student.grade)}
                    {result.student.workspace_name ? ` · ${result.student.workspace_name}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {result.subjects.map((subject) => (
                      <span key={subject} className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">{subject}</span>
                    ))}
                  </div>
                </div>
              </div>
              {result.student.access_code && (
                <p className="mt-4 text-[11px] text-slate-400">Kode portal: <span className="font-mono font-bold text-slate-500">{result.student.access_code}</span></p>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-file-invoice text-brand-600" />Tagihan</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead><tr className="border-b border-slate-100 text-[11px] font-bold uppercase text-slate-400"><th className="py-2">Periode</th><th className="py-2">Nominal</th><th className="py-2">Jatuh Tempo</th><th className="py-2">Status</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.fees.length === 0 ? <tr><td colSpan={4} className="py-8 text-center text-sm text-slate-500">Belum ada tagihan.</td></tr>
                    : result.fees.map((f) => (
                      <tr key={f.id}><td className="py-3 text-sm font-medium text-slate-700">{f.period}</td><td className="py-3 text-sm font-bold text-slate-800">{formatRupiah(f.amount)}</td><td className="py-3 text-sm text-slate-600">{dayjs(f.due_date).format("DD MMM YYYY")}</td><td className="py-3"><span className={`text-[11px] font-bold px-2 py-1 rounded-full border ${f.status === "PAID" ? "bg-success-50 text-success-700 border-success-200" : "bg-danger-50 text-danger-700 border-danger-200"}`}>{f.status}</span></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-file-analytics text-brand-600" />Laporan terbaru</h3>
              <div className="mt-4 flex flex-col gap-3">
                {result.reports.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">Belum ada laporan publish.</p>
                : result.reports.map((r) => (
                  <div key={r.id} className="p-4 rounded-2xl border border-slate-100 bg-white">
                    <div className="text-sm font-bold text-slate-800">{r.material}</div><div className="text-sm text-slate-600 mt-1">{r.progress}</div>{r.score != null && <div className="text-xs font-bold text-brand-600 mt-2">Nilai: {r.score}</div>}<div className="text-[11px] text-slate-400 mt-2">{dayjs(r.published_at).format("DD MMM YYYY")}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-calendar text-brand-600" />Jadwal 7 hari</h3>
              <div className="mt-4 flex flex-col gap-2">
                {result.sessions.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">Tidak ada sesi minggu ini.</p>
                : result.sessions.map((s) => (
                  <div key={s.id} className="flex justify-between items-center p-3 rounded-xl border border-slate-100"><span className="text-sm font-semibold text-slate-800">{s.subject} · {dayjs(s.start_at).format("ddd, DD MMM HH:mm")}</span><span className={`text-[11px] font-bold px-2 py-1 rounded-full ${s.status === "DONE" ? "bg-success-50 text-success-700" : "bg-brand-50 text-brand-700"}`}>{s.status}</span></div>
                ))}
              </div>
            </div>
          </div>
        )}
        <p className="text-center text-[11px] text-slate-400">Butuh bantuan? Hubungi guru via WA yang tertera di tagihan.</p>
      </div>
    </div>
  );
}
