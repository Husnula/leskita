"use client";

import type { PortalData } from "@/lib/parent-portal";
import { Badge, EmptyState, formatDateTime } from "./shared";

export function ReportsTab({ data }: { data: PortalData }) {
  const { reports, student } = data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Laporan Belajar</h1>
        <p className="text-xs text-slate-500 mt-0.5">Perkembangan belajar {student.name} dari guru.</p>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-3xl border border-slate-100 bg-white shadow-sm">
          <EmptyState icon="ti-file-analytics" title="Belum ada laporan" desc="Laporan akan muncul setelah guru mempublikasikan hasil pertemuan." />
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => {
            const when = report.sessionAt ?? report.publishedAt ?? report.createdAt;
            return (
              <article key={report.id} className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-brand-700">{report.subject ?? "Laporan"}</p>
                    <h3 className="text-sm font-bold text-slate-900 mt-1">{report.material}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(when)}</p>
                  </div>
                  {report.score != null && (
                    <span className="shrink-0 w-11 h-11 rounded-2xl bg-brand-600 text-white flex flex-col items-center justify-center leading-none">
                      <span className="text-base font-bold">{report.score}</span>
                      <span className="text-[8px] font-semibold uppercase tracking-wide opacity-80">Nilai</span>
                    </span>
                  )}
                </div>

                <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Progres</p>
                  <p className="text-xs text-slate-700 whitespace-pre-line">{report.progress}</p>
                </div>

                {report.homework && (
                  <div className="mt-2.5 flex items-start gap-2">
                    <i className="ti ti-notebook text-sm text-brand-600 mt-0.5" />
                    <p className="text-xs text-slate-600"><span className="font-bold text-slate-700">PR:</span> {report.homework}</p>
                  </div>
                )}

                {report.teacherNote && (
                  <div className="mt-2.5 flex items-start gap-2">
                    <i className="ti ti-message-circle text-sm text-slate-400 mt-0.5" />
                    <p className="text-xs text-slate-600 italic">“{report.teacherNote}”</p>
                  </div>
                )}

                <div className="mt-3 flex items-center gap-1.5">
                  <Badge tone="info">Dipublikasikan</Badge>
                  <span className="text-[10px] text-slate-400">{formatDateTime(report.publishedAt ?? report.createdAt)}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
