"use client";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useDebounce } from "@/lib/useDebounce";
import { logger } from "@/lib/logger";
import dayjs from "dayjs";
import 'dayjs/locale/id';
import { pdf } from '@react-pdf/renderer';
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { formatRupiah, generateInvoiceNo } from "@/lib/format";
import { generateReceiptNo } from "@/lib/billing";
import { buildFeeWaMessage, buildWaLink } from "@/lib/whatsapp";
import { useFeedback } from "@/components/UiFeedback";
dayjs.locale('id');
const PAGE_SIZE = 10;
const inputClass = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:bg-white focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none transition-all placeholder:text-slate-400";
type FeeRow = { id: string; invoice_no: string | null; receipt_no: string | null; paid_at: string | null; paid_amount: number | null; period: string; amount: number; status: string; due_date: string; created_at: string | null; description: string; charge_mode: string | null; students: { name: string; parent_phone: string | null } | null };
type StudentOpt = { id: string; name: string; fee_amount: number };
type GenNote = { student: string; reason: string };
type GenSummary = {
  created: number;
  total: number;
  monthlyCreated?: number;
  monthlyTotal?: number;
  period?: string;
  dueDate?: string;
  skipped: { perSession: GenNote[]; noFee: GenNote[]; existing: GenNote[] };
  perSession?: { ready: boolean; created: number; students: number; units: number; total: number; mergedUnits?: number; mergedTotal?: number; skipped: GenNote[] };
  package?: { ready: boolean; created: number; quota: number; total: number; skipped: GenNote[] };
};
export default function FeesPage() {
  const { toast, confirm } = useFeedback();
  const [fees, setFees] = useState<FeeRow[]>([]);
  const [students, setStudents] = useState<StudentOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 400);
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [paymentInstructions, setPaymentInstructions] = useState("Silakan transfer ke rekening BCA 1234567890 a.n Pengajar");
  const [pendingPayments, setPendingPayments] = useState(0);
  const [waTemplate, setWaTemplate] = useState("");
  const [formData, setFormData] = useState({ student_id: "", period: dayjs().format("YYYY-MM"), description: "Tagihan Les Bulanan", amount: 0, due_date: dayjs().add(10, 'day').format("YYYY-MM-DD") });
  const [genSummary, setGenSummary] = useState<GenSummary | null>(null);
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data: profile } = await supabase.from('profiles').select('tenant_id').eq('id', session.user.id).single() as { data: { tenant_id: string } | null };
      if (profile) {
        setTenantId(profile.tenant_id);
        const { data: studentsData } = await supabase.from('students').select('id, name, fee_amount').eq('tenant_id', profile.tenant_id).eq('status', 'ACTIVE');
        if (studentsData) setStudents(studentsData as StudentOpt[]);
        let query = supabase.from('fees').select('*, students!fees_student_id_fkey(name, parent_phone)', { count: 'exact' }).eq('tenant_id', profile.tenant_id);
        if (statusFilter !== "all") {
          if (statusFilter === "OVERDUE") query = query.neq('status','PAID').lt('due_date', dayjs().format('YYYY-MM-DD'));
          else query = query.eq('status', statusFilter);
        }
        if (debouncedSearch.trim()) {
          const q = debouncedSearch.trim().replace(/%/g,"");
          query = query.or(`invoice_no.ilike.%${q}%,period.ilike.%${q}%`);
        }
        const from = (page - 1) * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data: feesData, count, error: feesError } = await query.order('created_at', { ascending: false }).range(from, to) as { data: FeeRow[] | null; count: number | null; error: { message: string } | null };
        if (feesError) {
          logger.error("fetch fees query", feesError);
          toast("Gagal memuat tagihan: " + feesError.message, "error");
        }
        if (feesData) setFees(feesData as FeeRow[]);
        else setFees([]);
        setTotalCount(count ?? 0);
        const { data: ts } = await supabase.from('teacher_settings').select('payment_instructions, whatsapp_template').eq('tenant_id', profile.tenant_id).maybeSingle() as { data: { payment_instructions: string | null; whatsapp_template: string | null } | null };
        if (ts?.payment_instructions) setPaymentInstructions(ts.payment_instructions);
        if (ts?.whatsapp_template) setWaTemplate(ts.whatsapp_template);
        // Jumlah konfirmasi pembayaran yang menunggu verifikasi (migrasi 019).
        const { count: pendingCount } = await supabase
          .from('payments')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', profile.tenant_id)
          .eq('status', 'PENDING');
        setPendingPayments(pendingCount ?? 0);
      }
    } catch (e) { logger.error("fetch fees", e); } finally { setLoading(false); }
  }, [debouncedSearch, statusFilter, page]);
  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { setPage(1); }, [debouncedSearch, statusFilter]);
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name === 'student_id') {
      const st = students.find(s => s.id === value);
      setFormData(prev => ({ ...prev, student_id: value, amount: st ? st.fee_amount : prev.amount }));
    } else setFormData(prev => ({ ...prev, [name]: value }));
  };
  const handleCreateFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) return toast("Tenant tidak ditemukan.", "error");
    if (!formData.student_id) return toast("Pilih siswa.", "error");
    setIsSubmitting(true);
    try {
      const invoiceNo = generateInvoiceNo();
      const { error } = await supabase.from('fees').insert({ tenant_id: tenantId, student_id: formData.student_id, period: formData.period, description: formData.description, amount: Number(formData.amount), due_date: formData.due_date, status: 'UNPAID', invoice_no: invoiceNo } as never);
      if (error) throw error;
      setIsModalOpen(false); fetchData();
      toast("Tagihan dibuat.", "success");
    } catch (err: unknown) { logger.error("create fee", err); toast("Gagal: " + (err as Error).message, "error"); } finally { setIsSubmitting(false); }
  };
  const markAsPaid = async (id: string) => {
    const fee = fees.find((f) => f.id === id);
    if (fee?.status === 'PAID') return;
    const now = new Date().toISOString();
    const receiptNo = generateReceiptNo();
    const patch: Record<string, unknown> = { status: 'PAID', paid_at: now, paid_amount: fee?.amount ?? 0, receipt_no: receiptNo };
    const { error } = await supabase.from('fees').update(patch as never).eq('id', id);
    if (error) return toast(error.message, "error");
    // Catat sebagai pembayaran disetujui supaya portal wali bisa mengunduh kwitansi.
    // Abaikan kalau migrasi 019 belum jalan (tabel payments belum ada).
    if (fee && fee.amount > 0) {
      await supabase.from('payments').insert({
        tenant_id: tenantId,
        fee_id: id,
        amount: fee.amount,
        method: 'CASH',
        paid_at: now,
        status: 'APPROVED',
        receipt_no: receiptNo,
        note: 'Ditandai lunas oleh guru',
      } as never);
    }
    toast("Tagihan ditandai lunas.", "success");
    fetchData();
  };
  const downloadPDF = async (fee: FeeRow) => {
    try {
      const isReceipt = fee.status === 'PAID';
      const docNumber = isReceipt ? (fee.receipt_no ?? fee.invoice_no ?? "-") : (fee.invoice_no ?? "-");
      const docDate = dayjs(isReceipt ? (fee.paid_at ?? fee.created_at ?? undefined) : (fee.created_at ?? undefined)).format('DD MMMM YYYY');
      const docAmount = isReceipt ? Number(fee.paid_amount ?? fee.amount) : fee.amount;
      const blob = await pdf(<InvoiceDocument type={isReceipt ? 'RECEIPT' : 'INVOICE'} invoiceNumber={docNumber} date={docDate} studentName={fee.students?.name ?? fee.description ?? "Tagihan keluarga"} parentName="Orang Tua / Wali Siswa" period={fee.period} amount={docAmount} description={fee.description} paymentInstructions={paymentInstructions} />).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `${docNumber}.pdf`; a.click(); URL.revokeObjectURL(url);
    } catch { toast("Gagal membuat PDF.", "error"); }
  };
  const buildWaMessage = (fee: FeeRow) => buildFeeWaMessage(fee, { whatsapp_template: waTemplate, payment_instructions: paymentInstructions });
  const generateAutoFees = async () => {
    if (!tenantId) return toast("Tenant tidak ditemukan.", "error");
    if (!(await confirm({ title: "Auto-Generate Tagihan", message: "Buat tagihan bulan ini untuk semua siswa aktif yang belum punya tagihan? Nominal diambil dari tarif masing-masing siswa.", confirmLabel: "Ya, Buat Tagihan", danger: false }))) return;
    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("Sesi login tidak ditemukan. Coba muat ulang halaman.");

      const res = await fetch("/api/fees/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ period: dayjs().format("YYYY-MM") }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.message || "Gagal membuat tagihan.");

      setGenSummary(result as GenSummary);
      const skippedTotal = result.skipped.perSession.length + result.skipped.noFee.length + result.skipped.existing.length;
      toast(
        result.created > 0
          ? `${result.created} tagihan dibuat (${formatRupiah(result.total)}).${skippedTotal > 0 ? ` ${skippedTotal} siswa dilewati — lihat rinciannya.` : ""}`
          : result.message,
        result.created > 0 ? "success" : "info"
      );
      if (result.created > 0) fetchData();
    } catch (err: unknown) { logger.error("auto fees", err); toast("Gagal: " + (err as Error).message, "error"); } finally { setIsSubmitting(false); }
  };
  const isOverdue = (f: FeeRow) => f.status !== 'PAID' && dayjs(f.due_date).isBefore(dayjs(), 'day');
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
        <div><h1 className="text-2xl font-bold text-slate-900 tracking-tight">Tagihan & Pembayaran</h1><p className="text-sm text-slate-500 mt-1">Kelola tagihan, pantau overdue, WA & PDF.</p></div>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/dashboard/fees/submissions" className="relative w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold flex items-center justify-center gap-2">
            <i className="ti ti-receipt-2 text-lg" />Konfirmasi
            {pendingPayments > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-danger-500 text-white text-[10px] font-bold flex items-center justify-center">{pendingPayments > 99 ? "99+" : pendingPayments}</span>
            )}
          </Link>
          <button onClick={generateAutoFees} disabled={isSubmitting} className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"><i className={`ti ${isSubmitting ? 'ti-loader-2 animate-spin' : 'ti-refresh'} text-lg`} />Auto-Generate</button>
          <button onClick={() => setIsModalOpen(true)} className="w-full sm:w-auto px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2"><i className="ti ti-file-invoice text-lg" />Buat Tagihan</button>
        </div>
      </div>
      {genSummary && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm animate-fade-in-up">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <i className="ti ti-sparkles text-brand-500 text-lg" />
                Hasil Auto-Generate {genSummary.period}
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {genSummary.created > 0
                  ? `${genSummary.created} tagihan · total ${formatRupiah(genSummary.total)}${genSummary.dueDate ? ` · jatuh tempo ${dayjs(genSummary.dueDate).format('DD MMM YYYY')}` : ""}`
                  : "Tidak ada tagihan baru dibuat."}
              </p>
            </div>
            <button onClick={() => setGenSummary(null)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 shrink-0"><i className="ti ti-x" /></button>
          </div>

          {genSummary.created > 0 && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-600"><i className="ti ti-calendar-month" /> Tagihan bulanan</div>
                <div className="mt-1 text-sm font-bold text-slate-800">{genSummary.monthlyCreated ?? 0} tagihan</div>
                <div className="text-xs text-slate-500">{formatRupiah(genSummary.monthlyTotal ?? genSummary.total)}</div>
              </div>
              <div className={`rounded-xl border p-3 ${genSummary.perSession?.created ? "border-brand-200 bg-brand-50/60" : "border-slate-200 bg-slate-50"}`}>
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-600"><i className="ti ti-repeat" /> Tagihan per sesi</div>
                <div className="mt-1 text-sm font-bold text-slate-800">{genSummary.perSession?.created ?? 0} tagihan</div>
                <div className="text-xs text-slate-500">
                  {(genSummary.perSession?.units ?? 0) + (genSummary.perSession?.mergedUnits ?? 0)} pertemuan · {formatRupiah((genSummary.perSession?.total ?? 0) + (genSummary.perSession?.mergedTotal ?? 0))}
                </div>
                {(genSummary.perSession?.mergedUnits ?? 0) > 0 && (
                  <div className="text-[11px] text-slate-500">{genSummary.perSession?.mergedUnits} pertemuan digabung ke tagihan bulanan</div>
                )}
              </div>
              <div className={`rounded-xl border p-3 ${genSummary.package?.created ? "border-brand-200 bg-brand-50/60" : "border-slate-200 bg-slate-50"}`}>
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-600"><i className="ti ti-package" /> Paket pertemuan</div>
                <div className="mt-1 text-sm font-bold text-slate-800">{genSummary.package?.created ?? 0} tagihan paket</div>
                <div className="text-xs text-slate-500">
                  {genSummary.package?.quota ?? 0} pertemuan · {formatRupiah(genSummary.package?.total ?? 0)}
                </div>
                {genSummary.package?.ready === false && (
                  <div className="text-[11px] text-warning-600">Jalankan migrasi 020 untuk kolom mapel paket.</div>
                )}
              </div>
            </div>
          )}

          {(() => {
            const groups = [
              { key: "noFee", label: "Tarif belum diisi", tone: "warning", notes: genSummary.skipped.noFee },
              { key: "perSession", label: "Per sesi tanpa absensi", tone: "brand", notes: genSummary.skipped.perSession },
              { key: "existing", label: "Sudah punya tagihan", tone: "slate", notes: genSummary.skipped.existing },
              { key: "attendance", label: "Absensi belum bisa ditagih", tone: "danger", notes: genSummary.perSession?.skipped ?? [] },
              { key: "package", label: "Paket pertemuan", tone: "slate", notes: genSummary.package?.skipped ?? [] },
            ].filter(g => g.notes.length > 0);
            if (groups.length === 0) return null;
            return (
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {groups.map((group) => (
                  <div key={group.key} className={`rounded-xl border p-3 ${group.tone === "warning" ? "border-warning-200 bg-warning-50/60" : group.tone === "brand" ? "border-brand-200 bg-brand-50/60" : group.tone === "danger" ? "border-danger-200 bg-danger-50/60" : "border-slate-200 bg-slate-50"}`}>
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">{group.label} ({group.notes.length})</div>
                    <div className="mt-1 text-xs text-slate-700 leading-relaxed">
                      {group.notes.slice(0, 5).map(n => n.student).join(", ")}
                      {group.notes.length > 5 && ` +${group.notes.length - 5} lainnya`}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
        <div className="flex flex-col sm:flex-row justify-between items-center px-6 py-5 border-b border-slate-100 gap-4 bg-slate-50/50">
          <div className="relative w-full sm:max-w-md">
            <i className="ti ti-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-lg pointer-events-none" />
            <input type="text" placeholder="Cari invoice / periode..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 outline-none" />
          </div>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700">
            <option value="all">Semua Status</option><option value="UNPAID">Belum Lunas</option><option value="PAID">Lunas</option><option value="PARTIAL">Parsial</option><option value="OVERDUE">Overdue</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead><tr className="border-b border-slate-100 bg-slate-50/50">{["No. Tagihan","Nama Siswa","Keterangan","Periode","Jatuh Tempo","Nominal","Status",""].map((h,i)=><th key={h} className={`px-6 py-4 text-[11px] font-bold uppercase text-slate-400 ${i===7?'text-right':''}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100/80">
              {loading ? Array.from({length:4}).map((_,i)=><tr key={i}><td colSpan={8} className="px-6 py-4"><div className="h-5 bg-slate-100 rounded animate-pulse" /></td></tr>)
              : fees.length===0 ? <tr><td colSpan={8} className="p-20 text-center"><div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3 border border-slate-100"><i className="ti ti-receipt-2 text-3xl text-slate-300" /></div><h3 className="text-lg font-bold text-slate-700">Tidak ada tagihan</h3><p className="text-slate-500 text-sm max-w-[250px] mx-auto mt-1">Sesuaikan filter atau buat tagihan baru.</p></td></tr>
              : fees.map(fee => {
                const overdue = isOverdue(fee);
                return (
                  <tr key={fee.id} className={`hover:bg-slate-50/80 group ${overdue ? 'bg-danger-50/30' : ''}`}>
                    <td className="px-6 py-4 font-mono text-sm font-semibold text-brand-600">{fee.invoice_no}</td>
                    <td className="px-6 py-4 font-semibold text-slate-800 text-sm">{fee.students?.name ?? fee.description ?? "Tagihan keluarga"}</td>
                    <td className="px-6 py-4 text-xs text-slate-500 max-w-[220px] truncate" title={fee.description}>
                      {fee.charge_mode === 'PACKAGE' && <span className="mr-1.5 inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-100"><i className="ti ti-package" />Paket</span>}
                      {fee.description}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">{fee.period}</td>
                    <td className={`px-6 py-4 text-sm font-medium ${overdue ? 'text-danger-600 font-bold' : 'text-slate-600'}`}>{dayjs(fee.due_date).format('DD MMM YYYY')}{overdue && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-full bg-danger-500 text-white">OVERDUE</span>}</td>
                    <td className="px-6 py-4 text-sm font-bold text-slate-800">
                      <div>{formatRupiah(fee.amount)}</div>
                      {fee.status === 'PARTIAL' && Number(fee.paid_amount ?? 0) > 0 && (
                        <div className="text-[11px] font-medium text-warning-700">Terbayar {formatRupiah(Number(fee.paid_amount))}</div>
                      )}
                    </td>
                    <td className="px-6 py-4"><span className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${fee.status==='PAID'?'bg-success-50 text-success-700 border-success-200':fee.status==='PARTIAL'?'bg-warning-50 text-warning-700 border-warning-200':overdue?'bg-danger-50 text-danger-700 border-danger-200':'bg-slate-100 text-slate-600 border-slate-200'}`}>{fee.status==='PAID'?'Lunas':fee.status==='PARTIAL'?'Parsial':overdue?'Jatuh Tempo':'Belum Lunas'}</span></td>
                    <td className="px-6 py-4 text-right"><div className="flex justify-end gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                      {fee.status !== 'PAID' && <button onClick={()=>markAsPaid(fee.id)} title="Tandai Lunas" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-success-500 flex items-center justify-center hover:bg-success-50"><i className="ti ti-check text-base" /></button>}
                      <button onClick={()=>{ const msg=buildWaMessage(fee); window.open(buildWaLink(fee.students?.parent_phone ?? "", msg),'_blank'); }} title="WA" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-brand-500 flex items-center justify-center hover:bg-brand-50"><i className="ti ti-brand-whatsapp text-base" /></button>
                      <button onClick={()=>downloadPDF(fee)} title="PDF" className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 flex items-center justify-center hover:bg-slate-50"><i className="ti ti-download text-base" /></button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Menampilkan <strong className="text-slate-800">{fees.length}</strong> dari <strong className="text-slate-800">{totalCount}</strong> · Hal {page}/{totalPages}</span>
          <div className="flex gap-1">
            <button disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-white disabled:opacity-50 border border-transparent hover:border-slate-200"><i className="ti ti-chevron-left" /></button>
            <span className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700">{page}</span>
            <button disabled={page>=totalPages} onClick={()=>setPage(p=>Math.min(totalPages,p+1))} className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-white disabled:opacity-50 border border-transparent hover:border-slate-200"><i className="ti ti-chevron-right" /></button>
          </div>
        </div>
      </div>
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in-up">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden">
            <div className="flex justify-between items-center px-6 py-5 border-b border-slate-100"><h3 className="text-lg font-bold text-slate-800">Buat Tagihan Baru</h3><button onClick={()=>setIsModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400"><i className="ti ti-x text-xl" /></button></div>
            <form onSubmit={handleCreateFee} className="flex flex-col">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 p-6">
                <div className="col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Pilih Siswa *</label><select name="student_id" value={formData.student_id} onChange={handleInputChange} className={inputClass} required><option value="">-- Pilih Siswa --</option>{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                <div className="col-span-2 flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Deskripsi *</label><input type="text" name="description" value={formData.description} onChange={handleInputChange} className={inputClass} required /></div>
                <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Periode (YYYY-MM) *</label><input type="text" name="period" value={formData.period} onChange={handleInputChange} className={inputClass} required /></div>
                <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-slate-700">Nominal (Rp) *</label><input type="number" name="amount" value={formData.amount} onChange={handleInputChange} className={inputClass} required min={0} /></div>
                <div className="flex flex-col gap-2 sm:col-span-2"><label className="text-sm font-semibold text-slate-700">Jatuh Tempo *</label><input type="date" name="due_date" value={formData.due_date} onChange={handleInputChange} className={inputClass} required /></div>
              </div>
              <div className="flex justify-end gap-3 px-6 py-5 border-t border-slate-100 bg-slate-50/50"><button type="button" onClick={()=>setIsModalOpen(false)} className="px-5 py-2.5 rounded-xl font-semibold text-slate-600">Batal</button><button type="submit" disabled={isSubmitting} className="px-5 py-2.5 rounded-xl font-semibold bg-brand-600 text-white flex items-center gap-2 disabled:opacity-50"><i className={`ti ${isSubmitting?'ti-loader-2 animate-spin':'ti-receipt'} text-lg`} />{isSubmitting?'Menyimpan...':'Buat Tagihan'}</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
