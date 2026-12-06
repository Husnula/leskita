"use client";

import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/lib/format";

/** Tanggal lokal siap tampil, mis. "06 Des 2026". */
export function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

/** Tanggal + jam, mis. "Sab, 06 Des 2026 · 16:00". */
export function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.toLocaleDateString("id-ID", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })} · ${date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
}

export function formatTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export function dayParts(value: string | null | undefined) {
  const date = new Date(value ?? "");
  if (Number.isNaN(date.getTime())) return { day: "--", month: "---", weekday: "" };
  return {
    day: date.toLocaleDateString("id-ID", { day: "2-digit" }),
    month: date.toLocaleDateString("id-ID", { month: "short" }),
    weekday: date.toLocaleDateString("id-ID", { weekday: "long" }),
  };
}

export function todayInput() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60_000).toISOString().slice(0, 10);
}

export function rupiah(amount: number) {
  return formatRupiah(Math.round(Number(amount) || 0));
}

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<Tone, string> = {
  success: "bg-success-50 text-success-700 border-success-200",
  warning: "bg-warning-50 text-warning-600 border-amber-200",
  danger: "bg-danger-50 text-danger-600 border-danger-200",
  info: "bg-brand-50 text-brand-700 border-brand-200",
  neutral: "bg-slate-100 text-slate-600 border-slate-200",
};

export function Badge({ children, tone = "neutral", className = "" }: { children: React.ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full border ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function feeStatusMeta(status: string) {
  if (status === "PAID") return { label: "Lunas", tone: "success" as Tone };
  if (status === "PARTIAL") return { label: "Parsial", tone: "warning" as Tone };
  return { label: "Belum bayar", tone: "danger" as Tone };
}

export function paymentStatusMeta(status: string) {
  if (status === "APPROVED") return { label: "Diterima", tone: "success" as Tone };
  if (status === "REJECTED") return { label: "Ditolak", tone: "danger" as Tone };
  return { label: "Menunggu verifikasi", tone: "warning" as Tone };
}

export function methodLabel(method: string) {
  const map: Record<string, string> = { TRANSFER: "Transfer", CASH: "Tunai", QRIS: "QRIS", OTHER: "Lainnya" };
  return map[method] ?? method;
}

export function attendanceMeta(status: string | null) {
  if (status === "PRESENT") return { label: "Hadir", tone: "success" as Tone };
  if (status === "ABSENT_BILLABLE") return { label: "Tidak hadir", tone: "warning" as Tone };
  if (status === "ABSENT_FREE") return { label: "Tidak hadir", tone: "neutral" as Tone };
  return { label: "Belum dicatat", tone: "neutral" as Tone };
}

export function sessionStatusMeta(status: string) {
  if (status === "DONE") return { label: "Selesai", tone: "success" as Tone };
  if (status === "CANCELLED") return { label: "Dibatalkan", tone: "neutral" as Tone };
  return { label: "Terjadwal", tone: "info" as Tone };
}

export function CopyButton({ value, label = "Salin", copiedLabel = "Tersalin", className = "" }: { value: string; label?: string; copiedLabel?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Browser lama / bukan HTTPS: fallback textarea.
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition ${copied ? "bg-success-50 text-success-700 border-success-200" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"} ${className}`}
    >
      <i className={`ti ${copied ? "ti-check" : "ti-copy"} text-sm`} />
      {copied ? copiedLabel : label}
    </button>
  );
}

export function EmptyState({ icon, title, desc }: { icon: string; title: string; desc?: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
        <i className={`ti ${icon} text-2xl text-slate-300`} />
      </div>
      <p className="text-sm font-bold text-slate-700">{title}</p>
      {desc && <p className="text-xs text-slate-500 mt-1 max-w-[240px]">{desc}</p>}
    </div>
  );
}

export function BottomSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end">
      <button aria-label="Tutup" onClick={onClose} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]" />
      <div className="relative mx-auto w-full max-w-md max-h-[92vh] bg-white rounded-t-3xl shadow-2xl flex flex-col animate-fade-in-up">
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="h-1.5 w-10 rounded-full bg-slate-200" />
        </div>
        {children}
      </div>
    </div>
  );
}
