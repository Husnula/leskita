"use client";

import type { PortalData, PortalSession } from "@/lib/parent-portal";
import { Badge, EmptyState, attendanceMeta, dayParts, formatTime, sessionStatusMeta } from "./shared";

function SessionCard({ session, now }: { session: PortalSession; now: number }) {
  const parts = dayParts(session.startAt);
  const attendance = attendanceMeta(session.attendance);
  const status = sessionStatusMeta(session.status);
  const isPast = new Date(session.startAt).getTime() < now;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-sm">
      <div className={`w-12 rounded-xl py-1.5 text-center shrink-0 border ${isPast ? "bg-slate-50 border-slate-100" : "bg-brand-50 border-brand-100"}`}>
        <p className={`text-[10px] font-bold uppercase ${isPast ? "text-slate-500" : "text-brand-600"}`}>{parts.month}</p>
        <p className={`text-lg font-bold leading-none ${isPast ? "text-slate-700" : "text-brand-800"}`}>{parts.day}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-800 truncate">{session.subject}</p>
        <p className="text-[11px] text-slate-500 mt-0.5">{parts.weekday} · {formatTime(session.startAt)}</p>
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        {isPast ? <Badge tone={attendance.tone}>{attendance.label}</Badge> : <Badge tone={status.tone}>{status.label}</Badge>}
        {isPast && session.status === "CANCELLED" && <span className="text-[10px] text-slate-400">Dibatalkan</span>}
      </div>
    </div>
  );
}

export function ScheduleTab({ data }: { data: PortalData }) {
  const now = new Date(data.now).getTime();
  const upcoming = data.sessions
    .filter((session) => new Date(session.startAt).getTime() >= now && session.status !== "CANCELLED")
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const past = data.sessions
    .filter((session) => new Date(session.startAt).getTime() < now || session.status === "CANCELLED")
    .sort((a, b) => b.startAt.localeCompare(a.startAt));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Jadwal</h1>
        <p className="text-xs text-slate-500 mt-0.5">Pertemuan dan kehadiran {data.student.name}.</p>
      </div>

      <section>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Akan datang</h2>
          <span className="text-[11px] font-bold text-slate-400">{upcoming.length} pertemuan</span>
        </div>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
            <EmptyState icon="ti-calendar-off" title="Belum ada jadwal" desc="Jadwal pertemuan baru akan muncul di sini." />
          </div>
        ) : (
          <div className="space-y-2.5">
            {upcoming.map((session) => <SessionCard key={session.id} session={session} now={now} />)}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Riwayat</h2>
          <span className="text-[11px] font-bold text-slate-400">{past.length} pertemuan</span>
        </div>
        {past.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
            <EmptyState icon="ti-history" title="Belum ada riwayat" desc="Riwayat pertemuan akan tercatat setelah les berjalan." />
          </div>
        ) : (
          <div className="space-y-2.5">
            {past.slice(0, 20).map((session) => <SessionCard key={session.id} session={session} now={now} />)}
          </div>
        )}
      </section>
    </div>
  );
}
