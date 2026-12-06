import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/api-auth";
import { isValidAccessCode, normalizeAccessCode } from "@/lib/students";

export const runtime = "edge";

// Batas percobaan per IP, supaya kode tidak bisa ditebak berulang-ulang.
const hits = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, max = 10, windowMs = 60_000) {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  if (entry.count >= max) return true;
  entry.count++;
  return false;
}

function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "";
  return (request.headers.get("cf-connecting-ip") ?? forwarded ?? "unknown").trim() || "unknown";
}

type ParentStudent = {
  id: string;
  name: string;
  subject: string;
  grade: string | null;
  education_level: string | null;
  status: string;
  access_code: string | null;
  tenant_id: string;
  tenants: { workspace_name: string } | null;
};

type ParentFee = { id: string; period: string; amount: number; status: string; due_date: string; invoice_no: string | null };

// Portal orang tua: satu kode = satu siswa. Tanpa email, tanpa password.
export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "Server belum dikonfigurasi." }, { status: 500 });
  }

  if (rateLimited("parent:" + clientIp(request))) {
    return NextResponse.json({ success: false, message: "Terlalu banyak percobaan. Coba lagi 1 menit." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Permintaan tidak valid." }, { status: 400 });
  }

  const code = normalizeAccessCode(body.code);
  if (!isValidAccessCode(code)) {
    return NextResponse.json(
      { success: false, message: "Format kode belum benar. Contoh: LK-8F3K2A." },
      { status: 400 }
    );
  }

  const { data: student, error } = await supabaseAdmin
    .from("students")
    .select("id, name, subject, grade, education_level, status, access_code, tenant_id, tenants!inner(workspace_name)")
    .eq("access_code", code)
    .limit(1)
    .maybeSingle() as { data: ParentStudent | null; error: { message: string } | null };

  if (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
  if (!student) {
    return NextResponse.json(
      { success: false, message: "Kode tidak ditemukan. Cek lagi atau minta kode baru ke guru." },
      { status: 404 }
    );
  }

  // Mapel privat bisa lebih dari satu; tabel baru boleh belum ada saat migrasi tertunda.
  const { data: enrollmentRows } = await supabaseAdmin
    .from("student_subjects")
    .select("subject")
    .eq("student_id", student.id)
    .eq("status", "ACTIVE") as { data: { subject: string }[] | null };

  const subjects: string[] = [];
  for (const subject of [student.subject, ...(enrollmentRows ?? []).map((row) => row.subject)]) {
    if (subject && !subjects.some((item) => item.toLowerCase() === subject.toLowerCase())) subjects.push(subject);
  }

  const { data: directFees } = await supabaseAdmin
    .from("fees")
    .select("id, period, amount, status, due_date, invoice_no")
    .eq("student_id", student.id)
    .order("due_date", { ascending: false })
    .limit(20) as { data: ParentFee[] | null };

  // Tagihan gabungan keluarga punya student_id = null, jadi ambil lewat tabel link.
  // Kalau migrasi 012 belum jalan, linkError diabaikan dan portal tetap jalan.
  const { data: feeLinks, error: linkError } = await supabaseAdmin
    .from("fee_student_link")
    .select("fee_id")
    .eq("student_id", student.id) as { data: { fee_id: string }[] | null; error: { message: string } | null };

  let linkedFees: ParentFee[] = [];
  const linkedIds = Array.from(new Set((feeLinks ?? []).map((row) => row.fee_id)));
  if (!linkError && linkedIds.length) {
    const { data } = await supabaseAdmin
      .from("fees")
      .select("id, period, amount, status, due_date, invoice_no")
      .in("id", linkedIds)
      .limit(20) as { data: ParentFee[] | null };
    linkedFees = data ?? [];
  }

  const feeMap = new Map<string, ParentFee>();
  for (const fee of [...(directFees ?? []), ...linkedFees]) feeMap.set(fee.id, fee);
  const fees = Array.from(feeMap.values())
    .sort((a, b) => String(b.due_date).localeCompare(String(a.due_date)))
    .slice(0, 20);

  const { data: reports } = await supabaseAdmin
    .from("reports")
    .select("id, material, progress, score, published_at, created_at")
    .eq("student_id", student.id)
    .not("published_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(20) as { data: { id: string; material: string; progress: string; score: number | null; published_at: string | null }[] | null };

  const { data: sessions } = await supabaseAdmin
    .from("sessions")
    .select("id, subject, start_at, status")
    .eq("student_id", student.id)
    .gte("start_at", new Date(Date.now() - 7 * 86400000).toISOString())
    .order("start_at", { ascending: true })
    .limit(20) as { data: { id: string; subject: string; start_at: string; status: string }[] | null };

  return NextResponse.json({
    success: true,
    student: {
      id: student.id,
      name: student.name,
      grade: student.grade,
      education_level: student.education_level,
      status: student.status,
      access_code: student.access_code,
      workspace_name: student.tenants?.workspace_name ?? "",
    },
    subjects,
    fees: fees ?? [],
    reports: reports ?? [],
    sessions: sessions ?? [],
  });
}
