"use client";

import type { PortalData } from "@/lib/parent-portal";
import { buildWaLink } from "@/lib/whatsapp";
import { Badge, CopyButton, rupiah } from "./shared";

export function AccountTab({ data, onLogout }: { data: PortalData; onLogout: () => void }) {
  const { student, teacher, summary } = data;
  const bankValue = teacher.bank ? `${teacher.bank.name} ${teacher.bank.number} a.n. ${teacher.bank.holder}` : "";
  const waLink = teacher.whatsapp
    ? buildWaLink(teacher.whatsapp, `Halo Bapak/Ibu ${teacher.name || "Guru"}, saya wali dari ${student.name}.`)
    : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Akun</h1>
        <p className="text-xs text-slate-500 mt-0.5">Profil anak, kontak guru, dan panduan pembayaran.</p>
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 text-brand-800 flex items-center justify-center text-xl font-bold shrink-0">
            {student.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-slate-900 truncate">{student.name}</h2>
              <Badge tone={student.status === "ACTIVE" ? "success" : "neutral"}>{student.status === "ACTIVE" ? "Aktif" : "Tidak Aktif"}</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {[student.grade ? `Kelas ${student.grade}` : null, student.workspaceName].filter(Boolean).join(" · ")}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {student.subjects.map((subject) => (
                <span key={subject} className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">{subject}</span>
              ))}
            </div>
          </div>
        </div>

        {student.accessCode && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-slate-50 border border-slate-100 px-3.5 py-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Kode Portal</p>
              <p className="font-mono text-sm font-bold tracking-[0.15em] text-slate-800 mt-0.5">{student.accessCode}</p>
            </div>
            <CopyButton value={student.accessCode} label="Salin" />
          </div>
        )}
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-user-circle text-brand-600" />Data wali</h3>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">Nama wali</dt>
            <dd className="font-semibold text-slate-800 text-right">{student.parentName || "-"}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">Workspace</dt>
            <dd className="font-semibold text-slate-800 text-right">{student.workspaceName || "-"}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">Total tunggakan</dt>
            <dd className={`font-bold text-right ${summary.unpaidAmount > 0 ? "text-danger-600" : "text-success-600"}`}>{rupiah(summary.unpaidAmount)}</dd>
          </div>
        </dl>
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-brand-whatsapp text-success-600" />Kontak guru</h3>
        <p className="text-sm font-semibold text-slate-800 mt-2">{teacher.name || "Guru"}</p>
        {teacher.phone && <p className="text-xs text-slate-500">{teacher.phone}</p>}
        {waLink ? (
          <a href={waLink} target="_blank" rel="noreferrer" className="mt-3 w-full py-2.5 rounded-xl bg-success-600 hover:bg-success-700 text-white text-xs font-bold flex items-center justify-center gap-2">
            <i className="ti ti-brand-whatsapp text-base" />Chat via WhatsApp
          </a>
        ) : (
          <p className="text-xs text-slate-500 mt-2">Nomor WhatsApp guru belum diatur.</p>
        )}
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-building-bank text-brand-600" />Rekening pembayaran</h3>
          {teacher.bank && <CopyButton value={bankValue} label="Salin" />}
        </div>
        {teacher.bank ? (
          <div className="mt-3 rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
            <p className="text-[11px] font-semibold text-slate-500">Bank {teacher.bank.name}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="font-mono text-base font-bold text-slate-900 tracking-wide">{teacher.bank.number}</p>
              <CopyButton value={teacher.bank.number} label="Salin" />
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">a.n. {teacher.bank.holder}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-500 mt-2">Guru belum mengatur rekening. Hubungi guru untuk info pembayaran.</p>
        )}
        {teacher.paymentInstructions && (
          <p className="text-[11px] text-slate-600 mt-3 whitespace-pre-line">{teacher.paymentInstructions}</p>
        )}
      </div>

      <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><i className="ti ti-help-circle text-brand-600" />Cara bayar</h3>
        <ol className="mt-3 space-y-3">
          {[
            "Transfer sesuai nominal tagihan ke rekening guru di atas, atau bayar tunai saat pertemuan.",
            "Buka menu Tagihan, pilih tagihan, lalu ketuk Konfirmasi Pembayaran.",
            "Lampirkan bukti transfer bila ada, lalu kirim.",
            "Setelah guru memverifikasi, status berubah Lunas dan kwitansi PDF bisa diunduh.",
          ].map((step, index) => (
            <li key={step} className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">{index + 1}</span>
              <span className="text-xs text-slate-600 leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <button type="button" onClick={onLogout} className="w-full py-3 rounded-2xl border border-danger-200 bg-white text-danger-600 text-sm font-bold flex items-center justify-center gap-2">
        <i className="ti ti-logout text-base" />Keluar dari portal
      </button>

      <p className="text-center text-[10px] text-slate-400 pb-2">LesKita · Portal Orang Tua</p>
    </div>
  );
}
