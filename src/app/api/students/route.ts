import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher, type AdminClient } from "@/lib/api-auth";
import { getSubscriptionInfo } from "@/lib/subscription";
import { normalizeBillingTiming, normalizePackageSessions } from "@/lib/billing";
import {
  generateAccessCode,
  normalizeClassLevel,
  primarySubject,
  summarizeStudentFees,
  validateStudentAcademic,
  validateStudentSubjects,
  type StudentSubjectInput,
} from "@/lib/students";

export const runtime = "edge";

type TenantRow = {
  status: string;
  trial_end: string | null;
  subscription_end: string | null;
  extra_students: number | null;
  plan: { name: string; student_limit: number } | null;
};

type SubjectPayload = StudentSubjectInput & { subject: string; pricing_plan_id: string | null; fee_type: string; fee_amount: number; billing_timing: string; package_sessions: number };

// Kolom/tabel dari migrasi 010–015 bisa belum ada di database lama. Jangan sampai
// penyimpanan siswa gagal total hanya karena fitur baru belum dimigrasi.
const OPTIONAL_STUDENT_COLUMNS = ["pricing_plan_id", "discount_amount", "family_id", "education_level", "access_code"];

function isMissingSubjectsTable(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || (error.message ?? "").includes("student_subjects");
}

function parseSubjects(body: Record<string, unknown>): SubjectPayload[] {
  const raw = Array.isArray(body.subjects) ? (body.subjects as Record<string, unknown>[]) : [];
  const rows = raw.length
    ? raw.map((row) => ({
        subject: String(row.subject ?? "").trim(),
        pricing_plan_id: row.pricing_plan_id ? String(row.pricing_plan_id) : null,
        fee_type: row.fee_type === "PER_SESSION" ? "PER_SESSION" : "MONTHLY",
        fee_amount: Math.max(Number(row.fee_amount) || 0, 0),
        billing_timing: normalizeBillingTiming(row.billing_timing),
        package_sessions: normalizePackageSessions(row.package_sessions),
      }))
    : (() => {
        // Payload lama (satu mapel) tetap diterima.
        const subject = String(body.subject ?? "").trim();
        return subject
          ? [{
              subject,
              pricing_plan_id: body.pricing_plan_id ? String(body.pricing_plan_id) : null,
              fee_type: body.fee_type === "PER_SESSION" ? "PER_SESSION" : "MONTHLY",
              fee_amount: Math.max(Number(body.fee_amount) || 0, 0),
              billing_timing: "ARREAR",
              package_sessions: 8,
            }]
          : [];
      })();
  return rows.filter((row) => row.subject.length > 0);
}

function isMissingBillingColumns(error: { message?: string } | null) {
  if (!error) return false;
  return (error.message ?? "").includes("billing_timing") || (error.message ?? "").includes("package_sessions");
}

/** Tarif katalog harus milik tenant ini — id asing/asing di-null-kan, bukan dipercaya. */
async function sanitizePlanIds(db: AdminClient, tenantId: string, subjects: SubjectPayload[]) {
  const ids = Array.from(new Set(subjects.map((row) => row.pricing_plan_id).filter((id): id is string => Boolean(id))));
  if (ids.length === 0) return subjects;
  const { data, error } = await db
    .from("pricing_plans")
    .select("id")
    .eq("tenant_id", tenantId)
    .in("id", ids) as { data: { id: string }[] | null; error: { message: string } | null };
  // Tabel katalog belum ada (migrasi 010 belum jalan): simpan sebagai tarif manual.
  if (error) return subjects.map((row) => ({ ...row, pricing_plan_id: null }));
  const valid = new Set((data ?? []).map((row) => row.id));
  return subjects.map((row) => (row.pricing_plan_id && !valid.has(row.pricing_plan_id) ? { ...row, pricing_plan_id: null } : row));
}

function buildStudentPayload(body: Record<string, unknown>, subjects: SubjectPayload[], grade: string | null) {
  const fees = summarizeStudentFees(subjects);
  return {
    name: String(body.name ?? "").trim(),
    grade,
    education_level: body.education_level ? String(body.education_level) : null,
    subject: primarySubject(subjects),
    parent_name: String(body.parent_name ?? "").trim(),
    parent_email: String(body.parent_email ?? "").trim().toLowerCase(),
    phone: body.phone ? String(body.phone).trim() : null,
    parent_phone: body.phone ? String(body.phone).trim() : null,
    fee_amount: fees.fee_amount,
    fee_type: fees.fee_type,
    pricing_plan_id: fees.pricing_plan_id,
    discount_amount: Math.max(Number(body.discount_amount) || 0, 0),
    family_id: body.family_id ? String(body.family_id) : null,
    start_date: body.start_date ? String(body.start_date) : null,
    status: "ACTIVE",
  };
}

function validateBody(body: Record<string, unknown>, subjects: SubjectPayload[], grade: string | null) {
  if (!String(body.name ?? "").trim() || subjects.length === 0 || !String(body.parent_name ?? "").trim()) {
    return "Nama, minimal satu mapel, dan nama wali wajib diisi.";
  }
  const academicError = validateStudentAcademic({ education_level: body.education_level ? String(body.education_level) : null, grade });
  if (academicError) return academicError;
  const subjectError = validateStudentSubjects(subjects);
  if (subjectError) return subjectError;
  // Email wali opsional: cukup divalidasi saat diisi. Portal ortu memakai kode akses, bukan email.
  const parentEmail = String(body.parent_email ?? "").trim().toLowerCase();
  if (parentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) {
    return "Format email wali tidak valid.";
  }
  return null;
}

/** Simpan pendaftaran mapel; bila tabel belum ada, siswa tetap tersimpan dengan mapel utama. */
async function saveSubjects(db: AdminClient, tenantId: string, studentId: string, subjects: SubjectPayload[]) {
  const rows = subjects.map((row) => ({
    tenant_id: tenantId,
    student_id: studentId,
    subject: row.subject,
    pricing_plan_id: row.pricing_plan_id,
    fee_type: row.fee_type,
    fee_amount: row.fee_amount,
    billing_timing: row.billing_timing,
    package_sessions: row.package_sessions,
    status: "ACTIVE",
  }));
  const { error } = await db.from("student_subjects").insert(rows);
  if (isMissingSubjectsTable(error)) return null;
  if (isMissingBillingColumns(error)) {
    // Migrasi 019 belum jalan: simpan mapel tanpa mode bayar.
    const legacy = await db.from("student_subjects").insert(
      rows.map((row) => ({
        tenant_id: row.tenant_id,
        student_id: row.student_id,
        subject: row.subject,
        pricing_plan_id: row.pricing_plan_id,
        fee_type: row.fee_type,
        fee_amount: row.fee_amount,
        status: row.status,
      }))
    );
    return legacy.error ?? null;
  }
  return error ?? null;
}

/** Sinkronkan mapel saat edit: yang hilang di-nonaktifkan, bukan dihapus (jejak tagihan aman). */
async function syncSubjects(db: AdminClient, tenantId: string, studentId: string, subjects: SubjectPayload[]) {
  const { data: existing, error: readError } = await db
    .from("student_subjects")
    .select("id, subject, status")
    .eq("tenant_id", tenantId)
    .eq("student_id", studentId) as { data: { id: string; subject: string; status: string }[] | null; error: { message: string; code?: string } | null };
  if (isMissingSubjectsTable(readError)) return null;
  if (readError) return readError;

  const bySubject = new Map((existing ?? []).map((row) => [row.subject.trim().toLowerCase(), row]));
  const kept = new Set<string>();

  for (const row of subjects) {
    const key = row.subject.trim().toLowerCase();
    kept.add(key);
    const current = bySubject.get(key);
    const payload = {
      subject: row.subject,
      pricing_plan_id: row.pricing_plan_id,
      fee_type: row.fee_type,
      fee_amount: row.fee_amount,
      billing_timing: row.billing_timing,
      package_sessions: row.package_sessions,
      status: "ACTIVE",
    };
    const write = async (data: Record<string, unknown>) => current
      ? db.from("student_subjects").update(data as never).eq("id", current.id)
      : db.from("student_subjects").insert({ ...data, tenant_id: tenantId, student_id: studentId } as never);

    const { error } = await write(payload);
    if (isMissingBillingColumns(error)) {
      const legacy = {
        subject: row.subject,
        pricing_plan_id: row.pricing_plan_id,
        fee_type: row.fee_type,
        fee_amount: row.fee_amount,
        status: "ACTIVE",
      };
      const retry = await write(legacy);
      if (retry.error) return retry.error;
      continue;
    }
    if (error) return error;
  }

  for (const row of existing ?? []) {
    if (row.status === "ACTIVE" && !kept.has(row.subject.trim().toLowerCase())) {
      const { error } = await db.from("student_subjects").update({ status: "INACTIVE" }).eq("id", row.id);
      if (error) return error;
    }
  }
  return null;
}

// POST /api/students — buat siswa baru dengan pengecekan kuota di server.
// Kuota = limit paket + tambahan blok, dihitung dari SEMUA siswa (aktif + nonaktif).
export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLE_KEY belum diset di environment server." }, { status: 500 });
  }

  const auth = await requireTeacher(request, supabaseAdmin);
  if ("error" in auth) return auth.error;
  const { profile } = auth;

  if (!profile.tenant_id) {
    return NextResponse.json({ success: false, message: "Akun ini tidak terhubung ke workspace." }, { status: 403 });
  }

  try {
    const body = await request.json() as Record<string, unknown>;
    const level = body.education_level ? String(body.education_level) : null;
    const grade = normalizeClassLevel(level, body.grade ? String(body.grade) : null);

    let subjects = parseSubjects(body);
    const inputError = validateBody(body, subjects, grade);
    if (inputError) return NextResponse.json({ success: false, message: inputError }, { status: 400 });

    subjects = await sanitizePlanIds(supabaseAdmin, profile.tenant_id, subjects);
    const student = buildStudentPayload(body, subjects, grade);

    if (student.family_id) {
      const { data: family } = await supabaseAdmin.from("students").select("id").eq("id", student.family_id).eq("tenant_id", profile.tenant_id).maybeSingle();
      if (!family) return NextResponse.json({ success: false, message: "Keluarga tidak ditemukan di workspace ini." }, { status: 400 });
    }

    const { data: tenant } = await supabaseAdmin
      .from("tenants")
      .select("status, trial_end, subscription_end, extra_students, plan:plan_id(name, student_limit)")
      .eq("id", profile.tenant_id)
      .maybeSingle() as { data: TenantRow | null };

    if (!tenant) {
      return NextResponse.json({ success: false, message: "Workspace tidak ditemukan." }, { status: 404 });
    }

    // Mode baca saja: jangan sampai API ini jadi jalan pintas melewati RLS.
    const sub = getSubscriptionInfo(tenant);
    if (sub.isExpired) {
      return NextResponse.json(
        { success: false, message: "Masa aktif sudah berakhir. Akun dalam mode baca saja — hubungi admin untuk aktivasi." },
        { status: 403 }
      );
    }

    const { count, error: countError } = await supabaseAdmin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", profile.tenant_id);
    if (countError) throw countError;

    const used = count ?? 0;
    if (used >= sub.quotaLimit) {
      return NextResponse.json(
        {
          success: false,
          message: `Kuota siswa penuh (${used}/${sub.quotaLimit}). Siswa nonaktif tetap dihitung — tambah kuota atau upgrade paket untuk mendaftarkan siswa baru.`,
        },
        { status: 403 }
      );
    }

    let insertPayload: Record<string, unknown> = { ...student, tenant_id: profile.tenant_id, access_code: generateAccessCode() };
    let studentId: string | null = null;

    for (let attempt = 0; attempt < 8; attempt++) {
      const { data, error } = await supabaseAdmin
        .from("students")
        .insert(insertPayload)
        .select("id")
        .single() as { data: { id: string } | null; error: { message: string; code?: string } | null };

      if (!error && data) { studentId = data.id; break; }
      // Kode bentrok (sangat jarang): buat kode baru lalu coba lagi.
      if (error?.code === "23505" && error.message.includes("access_code")) {
        insertPayload = { ...insertPayload, access_code: generateAccessCode() };
        continue;
      }
      const missing = error ? OPTIONAL_STUDENT_COLUMNS.find((col) => error.message.includes(col)) : undefined;
      if (!missing) throw error ?? new Error("Data siswa tidak tersimpan.");
      const nextPayload = { ...insertPayload };
      delete nextPayload[missing];
      insertPayload = nextPayload;
    }

    if (!studentId) throw new Error("Data siswa tidak tersimpan.");

    // Mapel: kalau gagal, hapus siswa lagi supaya tidak ada data setengah jadi.
    const subjectError = await saveSubjects(supabaseAdmin, profile.tenant_id, studentId, subjects);
    if (subjectError) {
      await supabaseAdmin.from("students").delete().eq("id", studentId);
      throw subjectError;
    }

    return NextResponse.json({ success: true, id: studentId, message: "Data siswa disimpan." });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat menyimpan siswa." },
      { status: 500 }
    );
  }
}

// PUT /api/students — perbarui siswa + sinkronkan daftar mapelnya.
export async function PUT(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLE_KEY belum diset di environment server." }, { status: 500 });
  }

  const auth = await requireTeacher(request, supabaseAdmin);
  if ("error" in auth) return auth.error;
  const { profile } = auth;
  if (!profile.tenant_id) {
    return NextResponse.json({ success: false, message: "Akun ini tidak terhubung ke workspace." }, { status: 403 });
  }

  try {
    const body = await request.json() as Record<string, unknown>;
    const id = body.id ? String(body.id) : "";
    if (!id) return NextResponse.json({ success: false, message: "ID siswa wajib diisi." }, { status: 400 });

    const { data: current } = await supabaseAdmin
      .from("students")
      .select("id")
      .eq("id", id)
      .eq("tenant_id", profile.tenant_id)
      .maybeSingle() as { data: { id: string } | null };
    if (!current) return NextResponse.json({ success: false, message: "Siswa tidak ditemukan." }, { status: 404 });

    const { data: tenant } = await supabaseAdmin
      .from("tenants")
      .select("status, trial_end, subscription_end, extra_students, plan:plan_id(name, student_limit)")
      .eq("id", profile.tenant_id)
      .maybeSingle() as { data: TenantRow | null };
    if (!tenant) return NextResponse.json({ success: false, message: "Workspace tidak ditemukan." }, { status: 404 });

    const sub = getSubscriptionInfo(tenant);
    if (sub.isExpired) {
      return NextResponse.json(
        { success: false, message: "Masa aktif sudah berakhir. Akun dalam mode baca saja — hubungi admin untuk aktivasi." },
        { status: 403 }
      );
    }

    const level = body.education_level ? String(body.education_level) : null;
    const grade = normalizeClassLevel(level, body.grade ? String(body.grade) : null);

    let subjects = parseSubjects(body);
    const inputError = validateBody(body, subjects, grade);
    if (inputError) return NextResponse.json({ success: false, message: inputError }, { status: 400 });

    subjects = await sanitizePlanIds(supabaseAdmin, profile.tenant_id, subjects);
    const student = buildStudentPayload(body, subjects, grade);

    if (student.family_id) {
      const { data: family } = await supabaseAdmin.from("students").select("id").eq("id", student.family_id).eq("tenant_id", profile.tenant_id).maybeSingle();
      if (!family) return NextResponse.json({ success: false, message: "Keluarga tidak ditemukan di workspace ini." }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = { ...student };
    delete updatePayload.status; // status diubah dari tombol aktif/nonaktif

    let updateError: { message: string } | null = null;
    for (let attempt = 0; attempt < OPTIONAL_STUDENT_COLUMNS.length + 1; attempt++) {
      const { error } = await supabaseAdmin.from("students").update(updatePayload).eq("id", id);
      updateError = error;
      if (!error) break;
      const missing = OPTIONAL_STUDENT_COLUMNS.find((col) => error.message.includes(col));
      if (!missing) break;
      delete updatePayload[missing];
    }
    if (updateError) throw updateError;

    const subjectError = await syncSubjects(supabaseAdmin, profile.tenant_id, id, subjects);
    if (subjectError) throw subjectError;

    return NextResponse.json({ success: true, id, message: "Data siswa diperbarui." });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat memperbarui siswa." },
      { status: 500 }
    );
  }
}
