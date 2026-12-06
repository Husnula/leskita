import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/api-auth";
import { isValidAccessCode, normalizeAccessCode } from "@/lib/students";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { remainingAmount } from "@/lib/billing";

export const runtime = "edge";

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const PROOF_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const METHODS = ["TRANSFER", "CASH", "QRIS", "OTHER"];

type FeeRow = {
  id: string;
  tenant_id: string;
  student_id: string | null;
  amount: number;
  status: string;
  paid_amount?: number | null;
};

function bad(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

async function findStudent(supabaseAdmin: NonNullable<ReturnType<typeof getAdminClient>>, code: string) {
  const { data } = await supabaseAdmin
    .from("students")
    .select("id, tenant_id, name")
    .eq("access_code", code)
    .limit(1)
    .maybeSingle() as { data: { id: string; tenant_id: string; name: string } | null };
  return data;
}

/** Nominal yang sudah masuk = paid_amount, tapi tetap dibandingkan dengan total pembayaran disetujui. */
async function paidSoFar(
  supabaseAdmin: NonNullable<ReturnType<typeof getAdminClient>>,
  fee: FeeRow
) {
  const stored = Math.max(Number(fee.paid_amount) || 0, 0);
  const { data } = await supabaseAdmin
    .from("payments")
    .select("amount")
    .eq("fee_id", fee.id)
    .eq("status", "APPROVED") as { data: { amount: number }[] | null };
  const approved = (data ?? []).reduce((sum, row) => sum + Math.max(Number(row.amount) || 0, 0), 0);
  return Math.max(stored, approved);
}

// POST /api/parent/payments — wali mengirim konfirmasi pembayaran + bukti transfer.
export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) return bad("Server belum dikonfigurasi.", 500);

  if (rateLimited("parent-pay:" + clientIp(request), 12)) {
    return bad("Terlalu banyak percobaan. Coba lagi 1 menit.", 429);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return bad("Permintaan tidak valid. Kirim sebagai form-data.");
  }

  const code = normalizeAccessCode(form.get("code"));
  if (!isValidAccessCode(code)) return bad("Kode portal tidak valid.");

  const student = await findStudent(supabaseAdmin, code);
  if (!student) return bad("Kode portal tidak ditemukan.", 404);

  const feeId = String(form.get("fee_id") ?? "").trim();
  if (!feeId) return bad("Tagihan wajib dipilih.");

  const { data: fee, error: feeError } = await supabaseAdmin
    .from("fees")
    .select("id, tenant_id, student_id, amount, status, paid_amount")
    .eq("id", feeId)
    .maybeSingle() as { data: FeeRow | null; error: { message: string } | null };

  if (feeError) return bad("Jalankan migrasi 019_portal_payments.sql dulu.", 500);
  if (!fee || fee.tenant_id !== student.tenant_id) return bad("Tagihan tidak ditemukan.", 404);

  // Tagihan keluarga punya student_id = null; pastikan siswa ini memang tertaut.
  if (fee.student_id && fee.student_id !== student.id) {
    return bad("Tagihan ini bukan milik siswa Anda.", 403);
  }
  if (!fee.student_id) {
    const { data: link } = await supabaseAdmin
      .from("fee_student_link")
      .select("fee_id")
      .eq("fee_id", fee.id)
      .eq("student_id", student.id)
      .maybeSingle() as { data: { fee_id: string } | null };
    if (!link) return bad("Tagihan ini bukan milik siswa Anda.", 403);
  }

  const paid = await paidSoFar(supabaseAdmin, fee);
  const remaining = remainingAmount(fee.amount, paid);
  if (remaining <= 0 || fee.status === "PAID") return bad("Tagihan ini sudah lunas.", 409);

  const amount = Math.round(Number(form.get("amount")) || 0);
  if (amount <= 0) return bad("Nominal pembayaran harus lebih dari 0.");
  if (amount > remaining) {
    return bad(`Nominal melebihi sisa tagihan (maksimal Rp${remaining.toLocaleString("id-ID")}).`);
  }

  const rawMethod = String(form.get("method") ?? "TRANSFER").toUpperCase();
  const method = METHODS.includes(rawMethod) ? rawMethod : "TRANSFER";

  const rawPaidAt = String(form.get("paid_at") ?? "").trim();
  const paidAt = rawPaidAt ? new Date(rawPaidAt) : new Date();
  if (Number.isNaN(paidAt.getTime())) return bad("Tanggal transfer tidak valid.");

  const note = String(form.get("note") ?? "").trim().slice(0, 500) || null;

  // Bukti transfer opsional, tapi kalau ada harus JPG/PNG/WEBP/PDF maks 5 MB.
  let proofPath: string | null = null;
  const proof = form.get("proof");
  if (proof && typeof proof !== "string") {
    const file = proof as File;
    if (file.size > MAX_PROOF_BYTES) return bad("Ukuran bukti maksimal 5 MB.");
    const ext = PROOF_TYPES[file.type];
    if (!ext) return bad("Bukti harus berupa JPG, PNG, WEBP, atau PDF.");
    if (file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const path = `${fee.tenant_id}/${fee.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
      const { error: uploadError } = await supabaseAdmin.storage
        .from("payment-proofs")
        .upload(path, bytes, { contentType: file.type, upsert: false });
      if (uploadError) return bad("Bukti gagal diunggah: " + uploadError.message, 500);
      proofPath = path;
    }
  }

  const { data: created, error: insertError } = await supabaseAdmin
    .from("payments")
    .insert({
      tenant_id: fee.tenant_id,
      fee_id: fee.id,
      student_id: student.id,
      amount,
      method,
      paid_at: paidAt.toISOString(),
      note,
      proof_path: proofPath,
      status: "PENDING",
    })
    .select("id, amount, method, paid_at, status, note, created_at")
    .single() as {
      data: {
        id: string;
        amount: number;
        method: string;
        paid_at: string;
        status: string;
        note: string | null;
        created_at: string | null;
      } | null;
      error: { message: string } | null;
    };

  if (insertError || !created) {
    if (proofPath) await supabaseAdmin.storage.from("payment-proofs").remove([proofPath]);
    return bad("Konfirmasi gagal disimpan: " + (insertError?.message ?? "coba lagi."), 500);
  }

  return NextResponse.json({
    success: true,
    message: "Konfirmasi terkirim. Menunggu verifikasi guru.",
    payment: created,
  });
}
