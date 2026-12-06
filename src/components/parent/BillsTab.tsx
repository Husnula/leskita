"use client";

import { useMemo, useRef, useState } from "react";
import type { PortalData, PortalFee, PortalPayment } from "@/lib/parent-portal";
import { buildWaLink } from "@/lib/whatsapp";
import {
  Badge,
  BottomSheet,
  CopyButton,
  EmptyState,
  feeStatusMeta,
  formatDate,
  methodLabel,
  paymentStatusMeta,
  rupiah,
  todayInput,
} from "./shared";

type Filter = "unpaid" | "paid" | "all";

const METHODS = [
  { value: "TRANSFER", label: "Transfer bank" },
  { value: "CASH", label: "Tunai" },
  { value: "QRIS", label: "QRIS" },
  { value: "OTHER", label: "Lainnya" },
];

export function BillsTab({ data, code, onRefresh }: { data: PortalData; code: string; onRefresh: () => Promise<void> }) {
  const [filter, setFilter] = useState<Filter>("unpaid");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"detail" | "pay">("detail");
  const [downloading, setDownloading] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  // Form konfirmasi
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState(todayInput());
  const [method, setMethod] = useState("TRANSFER");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { fees, teacher, student } = data;
  const selected = fees.find((fee) => fee.id === selectedId) ?? null;

  const counts = useMemo(() => ({
    unpaid: fees.filter((fee) => fee.status !== "PAID").length,
    paid: fees.filter((fee) => fee.status === "PAID").length,
    all: fees.length,
  }), [fees]);

  const visibleFees = fees.filter((fee) => {
    if (filter === "unpaid") return fee.status !== "PAID";
    if (filter === "paid") return fee.status === "PAID";
    return true;
  });

  const openFee = (fee: PortalFee) => {
    setSelectedId(fee.id);
    setMode("detail");
    setNotice(null);
    setFormError(null);
  };

  const closeSheet = () => {
    setSelectedId(null);
    setMode("detail");
    setNotice(null);
    setFormError(null);
  };

  const startPay = (fee: PortalFee) => {
    setMode("pay");
    setAmount(String(fee.remaining));
    setPaidAt(todayInput());
    setMethod("TRANSFER");
    setNote("");
    setFile(null);
    setFormError(null);
    setNotice(null);
  };

  const submitPayment = async (fee: PortalFee) => {
    setFormError(null);
    const nominal = Math.round(Number(amount) || 0);
    if (nominal <= 0) return setFormError("Nominal pembayaran harus lebih dari 0.");
    if (nominal > fee.remaining) return setFormError(`Nominal melebihi sisa tagihan (${rupiah(fee.remaining)}).`);
    if (file && file.size > 5 * 1024 * 1024) return setFormError("Ukuran bukti maksimal 5 MB.");

    setSubmitting(true);
    try {
      const body = new FormData();
      body.append("code", code);
      body.append("fee_id", fee.id);
      body.append("amount", String(nominal));
      body.append("method", method);
      body.append("paid_at", new Date(`${paidAt}T12:00:00`).toISOString());
      if (note.trim()) body.append("note", note.trim());
      if (file) body.append("proof", file);

      const res = await fetch("/api/parent/payments", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFormError(json.message || "Konfirmasi gagal dikirim. Coba lagi.");
        return;
      }
      setMode("detail");
      setNotice({ tone: "success", text: "Konfirmasi terkirim. Guru akan memverifikasi pembayaran Anda." });
      await onRefresh();
    } catch {
      setFormError("Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  const downloadReceipt = async (fee: PortalFee, payment: PortalPayment) => {
    if (!payment.receiptNo) return;
    setDownloading(payment.id);
    setNotice(null);
    try {
      const [{ pdf }, { ReceiptDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./ReceiptDocument"),
      ]);
      const blob = await pdf(
        <ReceiptDocument
          receiptNo={payment.receiptNo}
          paidAt={payment.paidAt}
          amount={payment.amount}
          method={methodLabel(payment.method)}
          studentName={student.name}
          studentLabel={student.grade ? `Kelas ${student.grade}` : undefined}
          parentName={student.parentName}
          workspaceName={student.workspaceName}
          teacherName={teacher.name}
          periodLabel={fee.periodLabel}
          description={fee.description}
          accessCode={student.accessCode}
        />
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${payment.receiptNo}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setNotice({ tone: "danger", text: "Kwitansi gagal dibuat. Coba lagi." });
    } finally {
      setDownloading(null);
    }
  };

  const bankValue = teacher.bank
    ? `${teacher.bank.name} ${teacher.bank.number} a.n. ${teacher.bank.holder}`
    : "";
  const waLink = teacher.whatsapp
    ? buildWaLink(teacher.whatsapp, `Halo Bapak/Ibu ${teacher.name || "Guru"}, saya wali dari ${student.name}. Saya ingin bertanya tentang pembayaran les.`)
    : null;

  const unpaidTotal = fees.filter((fee) => fee.status !== "PAID").reduce((sum, fee) => sum + fee.remaining, 0);
  const paidTotal = fees.reduce((sum, fee) => sum + fee.paidAmount, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Tagihan</h1>
        <p className="text-xs text-slate-500 mt-0.5">Rincian pembayaran dan kwitansi {student.name}.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Belum dibayar</p>
          <p className={`text-lg font-bold mt-1 ${unpaidTotal > 0 ? "text-danger-600" : "text-success-600"}`}>{rupiah(unpaidTotal)}</p>
        </div>
        <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sudah dibayar</p>
          <p className="text-lg font-bold mt-1 text-slate-800">{rupiah(paidTotal)}</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {([
          { id: "unpaid", label: `Belum bayar (${counts.unpaid})` },
          { id: "paid", label: `Lunas (${counts.paid})` },
          { id: "all", label: `Semua (${counts.all})` },
        ] as { id: Filter; label: string }[]).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${filter === tab.id ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {visibleFees.length === 0 ? (
          <EmptyState
            icon="ti-receipt-off"
            title={filter === "paid" ? "Belum ada pembayaran lunas" : "Tidak ada tagihan"}
            desc={filter === "unpaid" ? "Semua tagihan sudah lunas. Terima kasih." : "Tagihan baru akan muncul di sini."}
          />
        ) : visibleFees.map((fee) => {
          const meta = feeStatusMeta(fee.status);
          return (
            <button
              key={fee.id}
              type="button"
              onClick={() => openFee(fee)}
              className={`w-full text-left rounded-2xl border border-slate-100 bg-white p-4 shadow-sm border-l-4 active:scale-[0.995] transition ${fee.status === "PAID" ? "border-l-success-500" : fee.status === "PARTIAL" ? "border-l-warning-500" : "border-l-danger-500"}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">{fee.description}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{fee.periodLabel}{fee.invoiceNo ? ` · ${fee.invoiceNo}` : ""}</p>
                </div>
                <Badge tone={meta.tone}>{meta.label}</Badge>
              </div>

              <div className="flex items-end justify-between mt-3 gap-2">
                <div>
                  <p className="text-base font-bold text-slate-900">{rupiah(fee.amount)}</p>
                  {fee.status === "PARTIAL" && (
                    <p className="text-[11px] font-semibold text-warning-600">Sisa {rupiah(fee.remaining)}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className={`text-[11px] font-semibold ${fee.overdueDays > 0 ? "text-danger-600" : "text-slate-500"}`}>
                    {fee.overdueDays > 0 ? `Lewat ${fee.overdueDays} hari` : `Jatuh tempo ${formatDate(fee.dueDate)}`}
                  </p>
                  {fee.package && (
                    <p className="text-[11px] text-slate-500 mt-0.5">Sisa {fee.package.remaining}/{fee.package.quota} pertemuan</p>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <BottomSheet open={Boolean(selected)} onClose={closeSheet}>
        {selected && (
          <>
            <div className="px-5 pb-3 pt-1 shrink-0 border-b border-slate-100">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {mode === "pay" && (
                      <button type="button" onClick={() => setMode("detail")} className="w-7 h-7 rounded-full border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                        <i className="ti ti-arrow-left text-sm" />
                      </button>
                    )}
                    <h3 className="text-base font-bold text-slate-900 truncate">{mode === "pay" ? "Konfirmasi Pembayaran" : selected.description}</h3>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">{selected.periodLabel}{selected.invoiceNo ? ` · ${selected.invoiceNo}` : ""}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone={feeStatusMeta(selected.status).tone}>{feeStatusMeta(selected.status).label}</Badge>
                  <button type="button" onClick={closeSheet} aria-label="Tutup" className="w-8 h-8 rounded-full border border-slate-200 text-slate-500 flex items-center justify-center">
                    <i className="ti ti-x text-base" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {notice && (
                <div className={`mb-4 rounded-xl border p-3 text-xs font-medium ${notice.tone === "success" ? "bg-success-50 border-success-200 text-success-700" : "bg-danger-50 border-danger-200 text-danger-600"}`}>
                  {notice.text}
                </div>
              )}

              {mode === "detail" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 border border-slate-100 p-3 text-center">
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Total</p>
                      <p className="text-xs font-bold text-slate-800 mt-1">{rupiah(selected.amount)}</p>
                    </div>
                    <div className="border-x border-slate-200">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Dibayar</p>
                      <p className="text-xs font-bold text-success-700 mt-1">{rupiah(selected.paidAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase text-slate-400">Sisa</p>
                      <p className={`text-xs font-bold mt-1 ${selected.remaining > 0 ? "text-danger-600" : "text-success-700"}`}>{rupiah(selected.remaining)}</p>
                    </div>
                  </div>

                  {selected.package && (
                    <div className="rounded-2xl border border-slate-100 bg-white p-4">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-bold text-slate-700">Paket pertemuan</span>
                        <span className="font-bold text-brand-700">{selected.package.remaining}/{selected.package.quota} sisa</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-brand-500 rounded-full" style={{ width: `${Math.min(Math.round((selected.package.used / selected.package.quota) * 100), 100)}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-2">Terpakai {selected.package.used} dari {selected.package.quota} pertemuan.</p>
                    </div>
                  )}

                  <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Jatuh tempo</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">{formatDate(selected.dueDate)}</p>
                    </div>
                    {selected.overdueDays > 0 ? (
                      <Badge tone="danger">Lewat {selected.overdueDays} hari</Badge>
                    ) : selected.status === "PAID" ? (
                      <Badge tone="success">Lunas</Badge>
                    ) : (
                      <Badge tone="info">{selected.remaining === selected.amount ? "Belum dibayar" : "Parsial"}</Badge>
                    )}
                  </div>

                  <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-brand-800 flex items-center gap-1.5"><i className="ti ti-building-bank text-sm" />Rekening Pembayaran</h4>
                      {teacher.bank && <CopyButton value={bankValue} label="Salin semua" />}
                    </div>
                    {teacher.bank ? (
                      <div className="mt-3">
                        <p className="text-[11px] font-semibold text-slate-500">Bank {teacher.bank.name}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <p className="font-mono text-lg font-bold text-slate-900 tracking-wide">{teacher.bank.number}</p>
                          <CopyButton value={teacher.bank.number} label="Salin" />
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">a.n. {teacher.bank.holder}</p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600 mt-2">Rekening belum diatur guru. Silakan hubungi guru untuk info pembayaran.</p>
                    )}
                    {teacher.paymentInstructions && (
                      <p className="text-[11px] text-slate-600 mt-3 whitespace-pre-line border-t border-brand-100 pt-2.5">{teacher.paymentInstructions}</p>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-700 mb-2">Riwayat pembayaran</h4>
                    {selected.payments.length === 0 ? (
                      <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-200 p-3 text-center">Belum ada pembayaran tercatat.</p>
                    ) : (
                      <div className="space-y-2">
                        {selected.payments.map((payment) => {
                          const meta = paymentStatusMeta(payment.status);
                          return (
                            <div key={payment.id} className="rounded-xl border border-slate-100 bg-white p-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-slate-800">{rupiah(payment.amount)}</p>
                                  <p className="text-[11px] text-slate-500 mt-0.5">{formatDate(payment.paidAt)} · {methodLabel(payment.method)}</p>
                                  {payment.receiptNo && <p className="text-[10px] font-mono text-slate-400 mt-0.5">{payment.receiptNo}</p>}
                                </div>
                                <Badge tone={meta.tone}>{meta.label}</Badge>
                              </div>
                              {payment.note && <p className="text-[11px] text-slate-600 mt-2">Catatan: {payment.note}</p>}
                              {payment.reviewNote && <p className="text-[11px] text-slate-600 mt-1">Verifikasi: {payment.reviewNote}</p>}
                              <div className="flex items-center gap-2 mt-2 flex-wrap">
                                {payment.proofUrl && (
                                  <a href={payment.proofUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700">
                                    <i className="ti ti-paperclip text-sm" />Lihat bukti
                                  </a>
                                )}
                                {payment.status === "APPROVED" && payment.receiptNo && (
                                  <button
                                    type="button"
                                    onClick={() => downloadReceipt(selected, payment)}
                                    disabled={downloading === payment.id}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-200 rounded-lg px-2 py-1 disabled:opacity-50"
                                  >
                                    <i className={`ti ${downloading === payment.id ? "ti-loader-2 animate-spin" : "ti-download"} text-sm`} />
                                    Kwitansi PDF
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600">
                    Sisa tagihan <span className="font-bold text-slate-900">{rupiah(selected.remaining)}</span>. Anda boleh membayar sebagian; status tagihan menjadi <span className="font-semibold">Parsial</span>.
                  </div>

                  {formError && <div className="rounded-xl border border-danger-200 bg-danger-50 p-3 text-xs font-medium text-danger-600">{formError}</div>}

                  <div>
                    <label className="text-xs font-bold text-slate-700">Nominal dibayar</label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      min={1}
                      max={selected.remaining}
                      className="mt-1.5 w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-base font-bold text-slate-900 focus:bg-white focus:border-brand-500 outline-none"
                    />
                    <div className="flex gap-2 mt-2">
                      <button type="button" onClick={() => setAmount(String(selected.remaining))} className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-100">Bayar penuh</button>
                      {selected.remaining > 1 && (
                        <button type="button" onClick={() => setAmount(String(Math.max(Math.floor(selected.remaining / 2), 1)))} className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200">Setengah</button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-bold text-slate-700">Tanggal bayar</label>
                      <input type="date" value={paidAt} max={todayInput()} onChange={(event) => setPaidAt(event.target.value)} className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none" />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700">Metode</label>
                      <select value={method} onChange={(event) => setMethod(event.target.value)} className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none">
                        {METHODS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700">Bukti transfer <span className="font-normal text-slate-400">(opsional)</span></label>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                      className="hidden"
                    />
                    <button type="button" onClick={() => fileRef.current?.click()} className="mt-1.5 w-full flex items-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-left">
                      <i className="ti ti-cloud-upload text-lg text-brand-600" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold text-slate-700 truncate">{file ? file.name : "Pilih foto / PDF bukti"}</span>
                        <span className="block text-[10px] text-slate-500">JPG, PNG, WEBP, atau PDF · maks 5 MB</span>
                      </span>
                      {file && <i className="ti ti-x text-slate-400" onClick={(event) => { event.stopPropagation(); setFile(null); }} />}
                    </button>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700">Catatan <span className="font-normal text-slate-400">(opsional)</span></label>
                    <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} placeholder="Mis. transfer dari rekening Bapak" className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-brand-500 outline-none resize-none" />
                  </div>

                  <button
                    type="button"
                    onClick={() => submitPayment(selected)}
                    disabled={submitting}
                    className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {submitting ? <i className="ti ti-loader-2 animate-spin text-lg" /> : <i className="ti ti-send text-base" />}
                    {submitting ? "Mengirim..." : "Kirim Konfirmasi"}
                  </button>
                  <p className="text-[10px] text-slate-400 text-center">Setelah guru memverifikasi, kwitansi PDF otomatis tersedia di riwayat pembayaran.</p>
                </div>
              )}
            </div>

            {mode === "detail" && (
              <div className="shrink-0 border-t border-slate-100 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white">
                {selected.remaining > 0 ? (
                  selected.payments.some((payment) => payment.status === "PENDING") ? (
                    <div className="rounded-xl bg-warning-50 border border-amber-200 p-3 text-xs font-semibold text-warning-600 text-center">
                      Menunggu verifikasi guru. Konfirmasi baru bisa dikirim setelah ini diproses.
                    </div>
                  ) : (
                    <button type="button" onClick={() => startPay(selected)} className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold flex items-center justify-center gap-2">
                      <i className="ti ti-wallet text-base" />Konfirmasi Pembayaran
                    </button>
                  )
                ) : (
                  <div className="rounded-xl bg-success-50 border border-success-200 p-3 text-xs font-semibold text-success-700 text-center">
                    Tagihan ini sudah lunas. Kwitansi bisa diunduh di riwayat pembayaran.
                  </div>
                )}
                {waLink && (
                  <a href={waLink} target="_blank" rel="noreferrer" className="mt-2 w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold flex items-center justify-center gap-2">
                    <i className="ti ti-brand-whatsapp text-base text-success-600" />Tanya guru via WhatsApp
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </BottomSheet>
    </div>
  );
}
