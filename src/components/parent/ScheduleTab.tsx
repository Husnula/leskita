"use client";

import { useMemo, useState } from "react";
import type { PortalData, PortalSession } from "@/lib/parent-portal";
import { Badge, EmptyState, attendanceMeta, dayParts, formatTime, sessionStatusMeta } from "./shared";

type ScheduleView = "upcoming" | "past";
type PeriodFilter = "all" | "week" | "month" | "custom";

function toMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthKey: string, style: "long" | "short" = "long") {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return monthKey;
  return new Date(year, month - 1, 1).toLocaleDateString("id-ID", {
    month: style,
    year: "numeric",
  });
}

function getWeekBounds(anchorMs: number) {
  const start = new Date(anchorMs);
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - mondayOffset);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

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
  const [view, setView] = useState<ScheduleView>("upcoming");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => toMonthKey(new Date(data.now)));

  const upcoming = useMemo(
    () =>
      data.sessions
        .filter((session) => new Date(session.startAt).getTime() >= now && session.status !== "CANCELLED")
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [data.sessions, now],
  );

  const past = useMemo(
    () =>
      data.sessions
        .filter((session) => new Date(session.startAt).getTime() < now || session.status === "CANCELLED")
        .sort((a, b) => b.startAt.localeCompare(a.startAt)),
    [data.sessions, now],
  );

  const activeList = view === "upcoming" ? upcoming : past;
  const currentMonthKey = toMonthKey(new Date(now));
  const weekBounds = useMemo(() => getWeekBounds(now), [now]);

  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const session of activeList) {
      keys.add(toMonthKey(new Date(session.startAt)));
    }
    const sorted = Array.from(keys).sort((a, b) =>
      view === "upcoming" ? a.localeCompare(b) : b.localeCompare(a),
    );
    return sorted;
  }, [activeList, view]);

  const effectiveMonth = monthOptions.includes(selectedMonth)
    ? selectedMonth
    : (monthOptions[0] ?? currentMonthKey);

  const filtered = useMemo(() => {
    if (period === "all") return activeList;
    if (period === "week") {
      return activeList.filter((session) => {
        const ms = new Date(session.startAt).getTime();
        return ms >= weekBounds.startMs && ms < weekBounds.endMs;
      });
    }
    const targetMonth = period === "month" ? currentMonthKey : effectiveMonth;
    return activeList.filter((session) => toMonthKey(new Date(session.startAt)) === targetMonth);
  }, [activeList, currentMonthKey, effectiveMonth, period, weekBounds]);

  function handleSwitchView(nextView: ScheduleView) {
    setView(nextView);
    if (period === "custom") {
      setPeriod("all");
    }
  }

  const periodLabel =
    period === "all"
      ? view === "upcoming"
        ? "Semua jadwal mendatang"
        : "Semua riwayat"
      : period === "week"
        ? "Pekan ini"
        : period === "month"
          ? formatMonthLabel(currentMonthKey)
          : formatMonthLabel(effectiveMonth);

  const emptyCopy =
    period === "all"
      ? view === "upcoming"
        ? { icon: "ti-calendar-off", title: "Belum ada jadwal", desc: "Jadwal pertemuan baru akan muncul di sini." }
        : { icon: "ti-history", title: "Belum ada riwayat", desc: "Riwayat pertemuan akan tercatat setelah les berjalan." }
      : {
          icon: "ti-calendar-search",
          title: "Tidak ada pertemuan",
          desc: `Tidak ada ${view === "upcoming" ? "jadwal" : "riwayat"} pada ${periodLabel.toLowerCase()}.`,
        };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Jadwal</h1>
        <p className="text-xs text-slate-500 mt-0.5">Pertemuan dan kehadiran {data.student.name}.</p>
      </div>

      {/* Segmented tab kiri-kanan */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-slate-100/80 p-1" role="tablist" aria-label="Kategori jadwal">
        <button
          type="button"
          role="tab"
          aria-selected={view === "upcoming"}
          onClick={() => handleSwitchView("upcoming")}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${
            view === "upcoming"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <span>Akan datang</span>
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
            view === "upcoming" ? "bg-brand-100 text-brand-700" : "bg-slate-200/80 text-slate-600"
          }`}>
            {upcoming.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "past"}
          onClick={() => handleSwitchView("past")}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all ${
            view === "past"
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          <span>Riwayat</span>
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
            view === "past" ? "bg-brand-100 text-brand-700" : "bg-slate-200/80 text-slate-600"
          }`}>
            {past.length}
          </span>
        </button>
      </div>

      {/* Filter periode */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {(
          [
            { key: "all", label: "Semua" },
            { key: "week", label: "Pekan ini" },
            { key: "month", label: "Bulan ini" },
          ] as const
        ).map((item) => {
          const active = period === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setPeriod(item.key)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          );
        })}

        <select
          aria-label="Pilih bulan tertentu"
          value={period === "custom" ? effectiveMonth : ""}
          onChange={(event) => {
            const value = event.target.value;
            if (!value) {
              setPeriod("all");
              return;
            }
            setSelectedMonth(value);
            setPeriod("custom");
          }}
          disabled={monthOptions.length === 0}
          className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors outline-none ${
            period === "custom"
              ? "border-brand-600 bg-brand-600 text-white shadow-sm"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
          } disabled:opacity-50`}
        >
          <option value="" className="bg-white text-slate-700">
            Pilih bulan
          </option>
          {monthOptions.map((key) => (
            <option key={key} value={key} className="bg-white text-slate-800">
              {formatMonthLabel(key, "short")}
            </option>
          ))}
        </select>
      </div>

      {/* Ringkasan & daftar pertemuan */}
      <section>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">{periodLabel}</h2>
          <span className="text-[11px] font-bold text-slate-400">{filtered.length} pertemuan</span>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
            <EmptyState icon={emptyCopy.icon} title={emptyCopy.title} desc={emptyCopy.desc} />
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((session) => (
              <SessionCard key={session.id} session={session} now={now} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
