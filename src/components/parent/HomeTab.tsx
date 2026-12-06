"use client";

import type { PortalData } from "@/lib/parent-portal";
import { Badge, CopyButton, EmptyState, dayParts, formatDateTime, rupiah } from "./shared";

export function HomeTab({ data, onGo }: { data: PortalData; onGo: (tab: "bills" | "reports" | "schedule") => void }) {
  const { student, summary, fees, reports, sessions } = data;
  const now = new Date(data.now).getTime();
  const nextSession = sessions.find((session) => session.status !== "CANCELLED" && new Date(session.startAt).getTime() >= now);
  const latestReport = reports[0];
  const latestFee = fees[0];
  const packages = fees.filter((fee) => fee.package && fee.package.remaining > 0);

  return (
    <div className="space-y-4">
      <div className="px-1">
        <p className="text-xs font-semibold text-slate-500">Assalamu&apos;alaikum,</p>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">{student.parentName || "Bapak/Ibu Wali"}</h1>
      </div>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-800 p-5 text-white shadow-lg shadow-brand-700/20">
        <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/10" />
        <div className="absolute -right-2 top-16 w-20 h-20 rounded-full bg-white/10" />
        <div className="relative flex items-start gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center text-2xl font-bold shrink-0">
            {student.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold leading-tight truncate">{student.name}</h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 border border-white/30">
                {student.status === "ACTIVE" ? "Aktif" : "Tidak Aktif"}
              </span>
            </div>
            <p className="text-[13px] text-white/80 mt-0.5">
              {[student.grade ? `Kelas ${student.grade}` : null, student.workspaceName].filter(Boolean).join(" · ")}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {student.subjects.map((subject) => (
                <span key={subject} className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/15 border border-white/20">{subject}</span>
              ))}
            </div>
          </div>
        </div>
        {student.accessCode && (
          <div className="relative mt-4 flex items-center justify-between gap-2 rounded-xl bg-black/15 border border-white/15 px-3 py-2">
            <div>
              <p className="text-[9px] uppercase tracking-wider text-white/60 font-bold">Kode Portal</p>
              <p className="font-mono font-bold tracking-[0.15em] text-sm">{student.accessCode}</p>
            </div>
            <CopyButton value={student.accessCode} label="Salin kode" className="!bg-white/15 !text-white !border-white/25 hover:!bg-white/25" />
          </div>
        )}
      </div>

      {summary.overdueCount > 0 && (
        <button type="button" onClick={() => onGo("bills")} className="w-full flex items-center gap-3 rounded-2xl border border-danger-200 bg-danger-50 px-4 py-3 text-left">
          <span className="w-9 h-9 rounded-xl bg-danger-100 text-danger-600 flex items-center justify-center shrink-0"><i className="ti ti-alert-triangle text-lg" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-danger-700">{summary.overdueCount} tagihan lewat jatuh tempo</span>
            <span className="block text-xs text-danger-600/80">Segera lakukan pembayaran agar les tetap lancar.</span>
          </span>
          <i className="ti ti-chevron-right text-danger-500" />
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => onGo("bills")} className="col-span-2 text-left rounded-3xl border border-slate-100 bg-white p-5 shadow-sm active:scale-[0.99] transition">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total belum dibayar</p>
              <p className={`text-2xl font-bold mt-1 ${summary.unpaidAmount > 0 ? "text-danger-600" : "text-success-600"}`}>{rupiah(summary.unpaidAmount)}</p>
              <p className="text-xs text-slate-500 mt-1">
                {summary.unpaidCount > 0 ? `${summary.unpaidCount} tagihan terbuka` : "Semua tagihan sudah lunas"}
              </p>
            </div>
            <span className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0"><i className="ti ti-file-invoice text-xl" /></span>
          </div>
          <div className="mt-3 flex items-center gap-1 text-xs font-bold text-brand-700">
            Lihat semua tagihan <i className="ti ti-arrow-right text-sm" />
          </div>
        </button>

        <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sudah dibayar</p>
          <p className="text-lg font-bold text-slate-800 mt-1">{rupiah(summary.paidAmount)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{fees.filter((fee) => fee.status === "PAID").length} tagihan lunas</p>
        </div>

        <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sisa paket</p>
          <p className="text-lg font-bold text-slate-800 mt-1">{summary.packageRemaining > 0 ? `${summary.packageRemaining} pertemuan` : "—"}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{summary.packageRemaining > 0 ? "Siap dipakai" : "Tidak ada paket aktif"}</p>
        </div>
      </div>

      {packages.length > 0 && (
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-ticket text-brand-600" />Paket pertemuan</h3>
            <button type="button" onClick={() => onGo("bills")} className="text-[11px] font-bold text-brand-700">Detail</button>
          </div>
          <div className="mt-3 space-y-3">
            {packages.map((fee) => {
              const pkg = fee.package!;
              const percent = Math.min(Math.round((pkg.used / pkg.quota) * 100), 100);
              return (
                <div key={fee.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-700 truncate pr-2">{fee.description}</span>
                    <span className="font-bold text-slate-800 shrink-0">{pkg.remaining}/{pkg.quota} sisa</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-calendar-event text-brand-600" />Pertemuan berikutnya</h3>
          <button type="button" onClick={() => onGo("schedule")} className="text-[11px] font-bold text-brand-700">Jadwal</button>
        </div>
        {nextSession ? (
          <div className="mt-3 flex items-center gap-3">
            <div className="w-12 rounded-xl bg-brand-50 border border-brand-100 py-1.5 text-center shrink-0">
              <p className="text-[10px] font-bold uppercase text-brand-600">{dayParts(nextSession.startAt).month}</p>
              <p className="text-lg font-bold text-brand-800 leading-none">{dayParts(nextSession.startAt).day}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-800 truncate">{nextSession.subject}</p>
              <p className="text-xs text-slate-500 mt-0.5">{formatDateTime(nextSession.startAt)}</p>
            </div>
            <Badge tone="info">Terjadwal</Badge>
          </div>
        ) : (
          <p className="text-xs text-slate-500 mt-3">Belum ada jadwal pertemuan berikutnya.</p>
        )}
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-file-analytics text-brand-600" />Laporan terbaru</h3>
          <button type="button" onClick={() => onGo("reports")} className="text-[11px] font-bold text-brand-700">Semua</button>
        </div>
        {latestReport ? (
          <button type="button" onClick={() => onGo("reports")} className="mt-3 w-full text-left rounded-2xl border border-slate-100 bg-slate-50/60 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{latestReport.subject ?? "Laporan belajar"} · {formatDateTime(latestReport.sessionAt ?? latestReport.publishedAt ?? latestReport.createdAt)}</p>
                <p className="text-sm font-bold text-slate-800 mt-1 truncate">{latestReport.material}</p>
                <p className="text-xs text-slate-600 mt-1 line-clamp-2">{latestReport.progress}</p>
              </div>
              {latestReport.score != null && (
                <span className="shrink-0 w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center text-sm font-bold">{latestReport.score}</span>
              )}
            </div>
          </button>
        ) : (
          <p className="text-xs text-slate-500 mt-3">Belum ada laporan yang dipublikasikan guru.</p>
        )}
      </div>

      {latestFee && latestFee.status !== "PAID" && (
        <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">Tagihan terdekat</h3>
            <Badge tone="danger">Belum bayar</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-2">{latestFee.periodLabel} · {latestFee.description}</p>
          <div className="flex items-end justify-between mt-2">
            <div>
              <p className="text-lg font-bold text-slate-900">{rupiah(latestFee.remaining)}</p>
              <p className="text-[11px] text-slate-500">Jatuh tempo {latestFee.dueDate ? new Date(`${latestFee.dueDate}T12:00:00`).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-"}</p>
            </div>
            <button type="button" onClick={() => onGo("bills")} className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold">Bayar</button>
          </div>
        </div>
      )}

      {fees.length === 0 && (
        <EmptyState icon="ti-receipt-off" title="Belum ada tagihan" desc="Tagihan akan muncul di sini setelah guru menerbitkannya." />
      )}
    </div>
  );
}
