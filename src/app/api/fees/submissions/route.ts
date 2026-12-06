import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";

export const runtime = "edge";

type SubmissionRow = {
  id: string;
  fee_id: string;
  student_id: string | null;
  amount: number;
  method: string;
  paid_at: string;
  note: string | null;
  proof_path: string | null;
  status: string;
  created_at: string | null;
};

// GET /api/fees/submissions?status=PENDING — daftar konfirmasi pembayaran untuk guru.
export async function GET(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "Server belum dikonfigurasi." }, { status: 500 });
  }

  const auth = await requireTeacher(request, supabaseAdmin);
  if ("error" in auth) return auth.error;
  const { profile } = auth;
  if (!profile.tenant_id) {
    return NextResponse.json({ success: false, message: "Akun ini tidak terhubung ke workspace." }, { status: 403 });
  }

  const url = new URL(request.url);
  const rawStatus = (url.searchParams.get("status") ?? "PENDING").toUpperCase();
  const status = ["PENDING", "APPROVED", "REJECTED", "ALL"].includes(rawStatus) ? rawStatus : "PENDING";

  let query = supabaseAdmin
    .from("payments")
    .select("id, fee_id, student_id, amount, method, paid_at, note, proof_path, status, created_at")
    .eq("tenant_id", profile.tenant_id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (status !== "ALL") query = query.eq("status", status);

  const { data, error } = await query as { data: SubmissionRow[] | null; error: { message: string } | null };
  if (error) {
    return NextResponse.json(
      { success: false, message: "Jalankan migrasi 019_portal_payments.sql dulu. " + error.message },
      { status: 500 }
    );
  }

  const rows = data ?? [];
  const feeIds = Array.from(new Set(rows.map((row) => row.fee_id)));

  const { data: feeRows } = feeIds.length
    ? await supabaseAdmin
        .from("fees")
        .select("id, period, description, amount, paid_amount, status, student_id, students!fees_student_id_fkey(name)")
        .in("id", feeIds) as {
          data: {
            id: string;
            period: string;
            description: string;
            amount: number;
            paid_amount: number | null;
            status: string;
            student_id: string | null;
            students: { name: string } | { name: string }[] | null;
          }[] | null;
        }
    : { data: [] };

  const feeById = new Map((feeRows ?? []).map((fee) => [fee.id, fee]));

  const submissions = await Promise.all(
    rows.map(async (row) => {
      const fee = feeById.get(row.fee_id);
      let proofUrl: string | null = null;
      if (row.proof_path) {
        const { data: signed } = await supabaseAdmin.storage
          .from("payment-proofs")
          .createSignedUrl(row.proof_path, 3600);
        proofUrl = signed?.signedUrl ?? null;
      }
      const student = fee?.students
        ? Array.isArray(fee.students)
          ? fee.students[0]
          : fee.students
        : null;
      return {
        id: row.id,
        feeId: row.fee_id,
        studentName: student?.name ?? null,
        period: fee?.period ?? null,
        description: fee?.description ?? null,
        feeAmount: Number(fee?.amount) || 0,
        paidAmount: Number(fee?.paid_amount) || 0,
        feeStatus: fee?.status ?? null,
        amount: Number(row.amount) || 0,
        method: row.method,
        paidAt: row.paid_at,
        note: row.note,
        proofUrl,
        status: row.status,
        createdAt: row.created_at,
      };
    })
  );

  return NextResponse.json({ success: true, submissions });
}
