"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useFeedback } from "@/components/UiFeedback";
import { formatRupiah } from "@/lib/format";

type Submission = {
  id: string;
  feeId: string;
  studentName: string | null;
  period: string | null;
  description: string | null;
  feeAmount: number;
  paidAmount: number;
  feeStatus: string | null;
  amount: number;
  method: string;
  paidAt: string;
  note: string | null;
  proofUrl: string | null;
  status: string;
  createdAt: string | null;
};

type Filter = "PENDING" | "APPROVED" | "REJECTED" | "ALL";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "PENDING", label: "Menunggu" },
  { id: "APPROVED", label: "Diterima" },
  { id: "REJECTED", label: "Ditolak" },
  { id: "ALL", label: "Semua" },
];

const methodLabel = (method: string) => ({ TRANSFER: "Transfer", CASH: "Tunai", QRIS: "QRIS", OTHER: "Lainnya" })[method] ?? method;

const statusBadge = (status: string) => {
  if (status === "APPROVED") return "bg-success-50 text-success-700 border-success-200";
  if (status === "REJECTED") return "bg-danger-50 text-danger-600 border-danger-200";
  return "bg-warning-50 text-warning-600 border-amber-200";
};

const statusLabel = (status: string) => ({ APPROVED: "Diterima", REJECTED: "Ditolak" })[status] ?? "Menunggu";

export default function PaymentSubmissionsPage() {
  const { toast, confirm } = useFeedback();
  const [filter, setFilter] = useState<Filter>("PENDING");
  const [rows, setRows] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const fetchRows = useCallback(async (status: Filter) => {
    setLoading(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch(`/api/fees/submissions?status=${status}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.message || "Gagal memuat konfirmasi pembayaran.");
        setRows([]);
        return;
      }
      setRows(json.submissions as Submission[]);
    } catch {
      setError("Tidak bisa menghubungi server.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Muat ulang saat filter berubah (fetch dari API, sumber eksternal).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchRows(filter); }, [filter, fetchRows]);

  const review = async (row: Submission, action: "APPROVE" | "REJECT", note?: string) => {
    setBusyId(row.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch(`/api/fees/submissions/${row.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ action, review_note: note ?? "" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        toast(json.message || "Gagal memproses konfirmasi.", "error");
        return;
      }
      toast(json.message || "Konfirmasi diproses.", "success");
      setRejectingId(null);
      setReviewNote("");
      fetchRows(filter);
    } catch {
      toast("Tidak bisa menghubungi server.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const approve = async (row: Submission) => {
    const ok = await confirm({
      title: "Terima pembayaran?",
      message: `Terima ${formatRupiah(row.amount)} dari ${row.studentName ?? "siswa"}? Tagihan akan diperbarui dan nomor kwitansi otomatis diterbitkan.`,
      confirmLabel: "Ya, Terima",
      danger: false,
    });
    if (ok) await review(row, "APPROVE");
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div>
          <Link href="/dashboard/fees" className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 mb-2">
            <i className="ti ti-arrow-left text-sm" />Kembali ke Tagihan
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Verifikasi Pembayaran</h1>
          <p className="text-sm text-slate-500 mt-1">Konfirmasi transfer dari portal wali. Terima untuk melunasi tagihan dan menerbitkan kwitansi.</p>
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold border transition ${filter === item.id ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-2xl border border-danger-200 bg-danger-50 p-4 text-sm font-medium text-danger-600">{error}</div>}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <i className="ti ti-loader-2 text-3xl animate-spin text-brand-500" />
          <p className="text-sm text-slate-500">Memuat konfirmasi...</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm py-16 flex flex-col items-center text-center px-6">
          <div className="w-16 h-16 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
            <i className="ti ti-inbox text-3xl text-slate-300" />
          </div>
          <h3 className="text-base font-bold text-slate-700">Tidak ada konfirmasi</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-[280px]">
            {filter === "PENDING" ? "Semua konfirmasi pembayaran sudah diproses." : "Belum ada data pada filter ini."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((row) => {
            const isPdf = row.proofUrl?.toLowerCase().includes(".pdf");
            const remaining = Math.max(row.feeAmount - row.paidAmount, 0);
            return (
              <div key={row.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 truncate">{row.studentName ?? "Siswa"}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{row.description ?? "Tagihan"}{row.period ? ` · ${row.period}` : ""}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Tagihan {formatRupiah(row.feeAmount)} · sudah {formatRupiah(row.paidAmount)} · sisa {formatRupiah(remaining)}
                    </p>
                  </div>
                  <span className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full border ${statusBadge(row.status)}`}>{statusLabel(row.status)}</span>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Nominal dikonfirmasi</p>
                      <p className="text-lg font-bold text-slate-900">{formatRupiah(row.amount)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-slate-600">{methodLabel(row.method)}</p>
                      <p className="text-[11px] text-slate-500">{new Date(row.paidAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</p>
                    </div>
                  </div>
                  {row.note && <p className="text-[11px] text-slate-600 mt-2 border-t border-slate-200 pt-2">Catatan wali: {row.note}</p>}
                </div>

                <div className="flex items-center gap-3">
                  {row.proofUrl ? (
                    isPdf ? (
                      <a href={row.proofUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-xs font-bold text-brand-700 border border-brand-200 bg-brand-50 rounded-xl px-3 py-2">
                        <i className="ti ti-file-type-pdf text-base" />Buka bukti PDF
                      </a>
                    ) : (
                      <a href={row.proofUrl} target="_blank" rel="noreferrer" className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 shrink-0 group">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={row.proofUrl} alt="Bukti transfer" className="w-full h-full object-cover" />
                        <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/20 transition" />
                      </a>
                    )
                  ) : (
                    <span className="text-[11px] text-slate-400 flex items-center gap-1"><i className="ti ti-paperclip" />Tanpa bukti</span>
                  )}
                  {row.createdAt && <span className="text-[10px] text-slate-400 ml-auto">Dikirim {new Date(row.createdAt).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}</span>}
                </div>

                {row.status === "PENDING" && (
                  <div className="pt-1 border-t border-slate-100">
                    {rejectingId === row.id ? (
                      <div className="space-y-2">
                        <textarea
                          value={reviewNote}
                          onChange={(event) => setReviewNote(event.target.value)}
                          rows={2}
                          placeholder="Alasan penolakan (mis. nominal tidak sesuai)"
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none resize-none"
                        />
                        <div className="flex gap-2">
                          <button type="button" onClick={() => review(row, "REJECT", reviewNote)} disabled={busyId === row.id} className="flex-1 py-2 rounded-xl bg-danger-600 hover:bg-danger-500 text-white text-xs font-bold disabled:opacity-50">
                            {busyId === row.id ? "Memproses..." : "Kirim Penolakan"}
                          </button>
                          <button type="button" onClick={() => { setRejectingId(null); setReviewNote(""); }} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold">Batal</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => approve(row)} disabled={busyId === row.id} className="flex-1 py-2.5 rounded-xl bg-success-600 hover:bg-success-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50">
                          <i className={`ti ${busyId === row.id ? "ti-loader-2 animate-spin" : "ti-check"} text-sm`} />Terima
                        </button>
                        <button type="button" onClick={() => { setRejectingId(row.id); setReviewNote(""); }} className="flex-1 py-2.5 rounded-xl border border-danger-200 bg-white text-danger-600 hover:bg-danger-50 text-xs font-bold flex items-center justify-center gap-1.5">
                          <i className="ti ti-x text-sm" />Tolak
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {row.status === "REJECTED" && (
                  <p className="text-[11px] text-danger-600 bg-danger-50 border border-danger-200 rounded-lg px-3 py-2">Wali bisa mengirim ulang konfirmasi setelah memperbaiki data.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
