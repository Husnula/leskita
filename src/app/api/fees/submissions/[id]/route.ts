import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";
import { feeStatusFor, generateReceiptNo, remainingAmount } from "@/lib/billing";

export const runtime = "edge";

type PaymentRow = {
  id: string;
  tenant_id: string;
  fee_id: string;
  student_id: string | null;
  amount: number;
  status: string;
  receipt_no: string | null;
  proof_path: string | null;
  note: string | null;
};

type FeeRow = {
  id: string;
  amount: number;
  status: string;
  paid_amount: number | null;
  paid_at: string | null;
  receipt_no: string | null;
  student_id: string | null;
};

function bad(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

// POST /api/fees/submissions/[id] — guru menerima / menolak konfirmasi pembayaran.
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) return bad("Server belum dikonfigurasi.", 500);

  const auth = await requireTeacher(request, supabaseAdmin);
  if ("error" in auth) return auth.error;
  const { profile } = auth;
  if (!profile.tenant_id) return bad("Akun ini tidak terhubung ke workspace.", 403);

  const { id } = await ctx.params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return bad("Permintaan tidak valid.");
  }

  const action = String(body.action ?? "").toUpperCase();
  if (action !== "APPROVE" && action !== "REJECT") {
    return bad("Aksi harus APPROVE atau REJECT.");
  }
  const reviewNote = String(body.review_note ?? "").trim().slice(0, 500) || null;

  const { data: payment } = await supabaseAdmin
    .from("payments")
    .select("id, tenant_id, fee_id, student_id, amount, status, receipt_no, proof_path, note")
    .eq("id", id)
    .maybeSingle() as { data: PaymentRow | null };

  if (!payment || payment.tenant_id !== profile.tenant_id) {
    return bad("Konfirmasi pembayaran tidak ditemukan.", 404);
  }
  if (payment.status !== "PENDING") {
    return bad("Konfirmasi ini sudah diproses sebelumnya.", 409);
  }

  const now = new Date().toISOString();

  if (action === "REJECT") {
    const { error } = await supabaseAdmin
      .from("payments")
      .update({
        status: "REJECTED",
        review_note: reviewNote,
        reviewed_by: profile.id,
        reviewed_at: now,
        updated_at: now,
      } as never)
      .eq("id", payment.id)
      .eq("status", "PENDING");
    if (error) return bad("Gagal menolak konfirmasi: " + error.message, 500);

    return NextResponse.json({ success: true, message: "Konfirmasi ditolak.", status: "REJECTED" });
  }

  const { data: fee } = await supabaseAdmin
    .from("fees")
    .select("id, amount, status, paid_amount, paid_at, receipt_no, student_id")
    .eq("id", payment.fee_id)
    .maybeSingle() as { data: FeeRow | null };

  if (!fee) return bad("Tagihan tidak ditemukan.", 404);

  // Dasar perhitungan: paid_amount, tapi tetap dibandingkan dengan pembayaran yang sudah disetujui.
  const { data: approvedRows } = await supabaseAdmin
    .from("payments")
    .select("amount")
    .eq("fee_id", fee.id)
    .eq("status", "APPROVED")
    .neq("id", payment.id) as { data: { amount: number }[] | null };
  const approvedSum = (approvedRows ?? []).reduce(
    (sum, row) => sum + Math.max(Number(row.amount) || 0, 0),
    0
  );
  const basePaid = Math.max(Number(fee.paid_amount) || 0, approvedSum);
  const newPaid = Math.min(basePaid + (Number(payment.amount) || 0), Number(fee.amount) || 0);
  const feeStatus = feeStatusFor(Number(fee.amount) || 0, newPaid);

  // Nomor kwitansi per pembayaran. Unique index bisa menolak tabrakan; coba beberapa kali.
  let receiptNo = payment.receipt_no ?? "";
  let updated = false;
  for (let attempt = 0; attempt < 4 && !updated; attempt++) {
    if (!receiptNo) receiptNo = generateReceiptNo();
    const { error } = await supabaseAdmin
      .from("payments")
      .update({
        status: "APPROVED",
        review_note: reviewNote,
        reviewed_by: profile.id,
        reviewed_at: now,
        receipt_no: receiptNo,
        updated_at: now,
      } as never)
      .eq("id", payment.id)
      .eq("status", "PENDING");

    if (!error) {
      updated = true;
      break;
    }
    // 23505 = duplicate key (nomor kwitansi sudah dipakai).
    if (error.code === "23505") {
      receiptNo = "";
      continue;
    }
    return bad("Gagal menyetujui konfirmasi: " + error.message, 500);
  }
  if (!updated) return bad("Nomor kwitansi bentrok terus. Coba lagi.", 500);

  const feePatch = {
    paid_amount: newPaid,
    status: feeStatus,
    paid_at: feeStatus === "PAID" ? fee.paid_at ?? now : fee.paid_at,
    receipt_no: feeStatus === "PAID" ? receiptNo : fee.receipt_no,
    updated_at: now,
  };

  const { error: feeError } = await supabaseAdmin
    .from("fees")
    .update(feePatch as never)
    .eq("id", fee.id);
  if (feeError) return bad("Pembayaran tersimpan, tapi tagihan gagal diperbarui: " + feeError.message, 500);

  return NextResponse.json({
    success: true,
    message: feeStatus === "PAID" ? "Pembayaran diterima. Tagihan lunas." : "Pembayaran diterima. Tagihan menjadi parsial.",
    status: feeStatus,
    receipt_no: receiptNo,
    paid_amount: newPaid,
    remaining: remainingAmount(Number(fee.amount) || 0, newPaid),
  });
}
