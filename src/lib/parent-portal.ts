// Data portal orang tua: satu kode akses = satu siswa.
// Dipakai oleh /api/parent/lookup (lama) dan /api/parent/portal (baru),
// supaya bentuk data yang dikirim ke UI selalu sama.

import type { AdminClient } from "./api-auth";
import {
  feeStatusFor,
  formatPeriodLabel,
  overdueDays,
  packageUsage,
  remainingAmount,
  type PackageUsage,
} from "./billing";

export type PortalPayment = {
  id: string;
  amount: number;
  method: string;
  paidAt: string;
  note: string | null;
  status: string;
  reviewNote: string | null;
  receiptNo: string | null;
  proofUrl: string | null;
  createdAt: string | null;
};

export type PortalFee = {
  id: string;
  period: string;
  periodLabel: string;
  description: string;
  amount: number;
  paidAmount: number;
  remaining: number;
  status: string;
  dueDate: string;
  overdueDays: number;
  invoiceNo: string | null;
  receiptNo: string | null;
  chargeMode: string;
  quantity: number;
  unitAmount: number;
  package: PackageUsage | null;
  family: boolean;
  paidAt: string | null;
  payments: PortalPayment[];
};

export type PortalReport = {
  id: string;
  material: string;
  progress: string;
  homework: string | null;
  score: number | null;
  teacherNote: string | null;
  subject: string | null;
  sessionAt: string | null;
  publishedAt: string | null;
  createdAt: string | null;
};

export type PortalSession = {
  id: string;
  subject: string;
  startAt: string;
  status: string;
  attendance: string | null;
  classId: string | null;
};

export type PortalData = {
  now: string;
  student: {
    id: string;
    name: string;
    nickname: string | null;
    grade: string | null;
    educationLevel: string | null;
    status: string;
    accessCode: string | null;
    parentName: string;
    workspaceName: string;
    subjects: string[];
  };
  teacher: {
    name: string;
    phone: string | null;
    whatsapp: string | null;
    paymentInstructions: string | null;
    bank: { name: string; number: string; holder: string } | null;
  };
  summary: {
    unpaidAmount: number;
    paidAmount: number;
    unpaidCount: number;
    overdueCount: number;
    packageRemaining: number;
  };
  fees: PortalFee[];
  reports: PortalReport[];
  sessions: PortalSession[];
};

type StudentRow = {
  id: string;
  name: string;
  nickname: string | null;
  subject: string;
  grade: string | null;
  education_level: string | null;
  status: string;
  access_code: string | null;
  parent_name: string;
  tenant_id: string;
  tenants: { workspace_name: string } | { workspace_name: string }[] | null;
};

type FeeRow = {
  id: string;
  student_id: string | null;
  period: string;
  description: string;
  amount: number;
  status: string;
  due_date: string;
  invoice_no: string | null;
  receipt_no: string | null;
  quantity: number | null;
  unit_amount: number | null;
  paid_amount?: number | null;
  charge_mode?: string | null;
  paid_at: string | null;
};

type PaymentRow = {
  id: string;
  fee_id: string;
  amount: number;
  method: string;
  paid_at: string;
  note: string | null;
  proof_path: string | null;
  status: string;
  review_note: string | null;
  receipt_no: string | null;
  created_at: string | null;
};

type ReportRow = {
  id: string;
  material: string;
  progress: string;
  homework: string | null;
  score: number | null;
  teacher_note: string | null;
  published_at: string | null;
  created_at: string | null;
  sessions:
    | { subject: string | null; start_at: string | null }
    | { subject: string | null; start_at: string | null }[]
    | null;
};

type SessionRow = {
  id: string;
  subject: string;
  start_at: string;
  status: string;
  class_id: string | null;
};

type SettingsRow = {
  teacher_name: string | null;
  phone: string | null;
  payment_instructions: string | null;
  payment_whatsapp?: string | null;
  bank_name?: string | null;
  bank_account_number?: string | null;
  bank_account_name?: string | null;
};

const FEE_COLUMNS = "id, student_id, period, description, amount, status, due_date, invoice_no, receipt_no, quantity, unit_amount, paid_amount, charge_mode, paid_at";
const FEE_COLUMNS_LEGACY = "id, student_id, period, description, amount, status, due_date, invoice_no, receipt_no, quantity, unit_amount, paid_at";

function workspaceName(tenants: StudentRow["tenants"]) {
  if (!tenants) return "";
  return Array.isArray(tenants) ? tenants[0]?.workspace_name ?? "" : tenants.workspace_name;
}

async function loadSettings(supabaseAdmin: AdminClient, tenantId: string) {
  const full = "teacher_name, phone, payment_instructions, payment_whatsapp, bank_name, bank_account_number, bank_account_name";
  const { data, error } = await supabaseAdmin
    .from("teacher_settings")
    .select(full)
    .eq("tenant_id", tenantId)
    .maybeSingle() as { data: SettingsRow | null; error: { message: string } | null };

  if (!error) return data;
  // Migrasi 019 belum jalan: kolom rekening belum ada.
  const { data: legacy } = await supabaseAdmin
    .from("teacher_settings")
    .select("teacher_name, phone, payment_instructions")
    .eq("tenant_id", tenantId)
    .maybeSingle() as { data: SettingsRow | null };
  return legacy;
}

export type PortalResult =
  | { ok: true; data: PortalData }
  | { ok: false; status: number; message: string };

export async function loadParentPortal(
  supabaseAdmin: AdminClient,
  accessCode: string
): Promise<PortalResult> {
  const { data: student, error } = await supabaseAdmin
    .from("students")
    .select("id, name, nickname, subject, grade, education_level, status, access_code, parent_name, tenant_id, tenants!inner(workspace_name)")
    .eq("access_code", accessCode)
    .limit(1)
    .maybeSingle() as { data: StudentRow | null; error: { message: string } | null };

  if (error) return { ok: false, status: 500, message: error.message };
  if (!student) {
    return {
      ok: false,
      status: 404,
      message: "Kode tidak ditemukan. Cek lagi atau minta kode baru ke guru.",
    };
  }

  // Mapel privat (boleh lebih dari satu). Kolom billing_timing baru ada di migrasi 019.
  let enrollmentRows: { subject: string }[] | null = null;
  const enrolled = await supabaseAdmin
    .from("student_subjects")
    .select("subject")
    .eq("student_id", student.id)
    .eq("status", "ACTIVE") as { data: { subject: string }[] | null; error: { message: string } | null };
  enrollmentRows = enrolled.data;

  const subjects: string[] = [];
  for (const subject of [student.subject, ...(enrollmentRows ?? []).map((row) => row.subject)]) {
    if (subject && !subjects.some((item) => item.toLowerCase() === subject.toLowerCase())) {
      subjects.push(subject);
    }
  }

  let directFees: FeeRow[] = [];
  const direct = await supabaseAdmin
    .from("fees")
    .select(FEE_COLUMNS)
    .eq("student_id", student.id)
    .order("due_date", { ascending: false })
    .limit(60) as { data: FeeRow[] | null; error: { message: string } | null };

  if (direct.error) {
    const legacy = await supabaseAdmin
      .from("fees")
      .select(FEE_COLUMNS_LEGACY)
      .eq("student_id", student.id)
      .order("due_date", { ascending: false })
      .limit(60) as { data: FeeRow[] | null };
    directFees = legacy.data ?? [];
  } else {
    directFees = direct.data ?? [];
  }

  // Tagihan keluarga menyimpan student_id = null; ambil lewat fee_student_link.
  const { data: feeLinks, error: linkError } = await supabaseAdmin
    .from("fee_student_link")
    .select("fee_id")
    .eq("student_id", student.id) as { data: { fee_id: string }[] | null; error: { message: string } | null };

  let linkedFees: FeeRow[] = [];
  const linkedIds = Array.from(new Set((feeLinks ?? []).map((row) => row.fee_id)));
  if (!linkError && linkedIds.length) {
    const linked = await supabaseAdmin
      .from("fees")
      .select(FEE_COLUMNS)
      .in("id", linkedIds)
      .limit(60) as { data: FeeRow[] | null; error: { message: string } | null };
    const linkedRows = linked.error
      ? (await supabaseAdmin.from("fees").select(FEE_COLUMNS_LEGACY).in("id", linkedIds) as { data: FeeRow[] | null }).data
      : linked.data;
    linkedFees = linkedRows ?? [];
  }

  const feeMap = new Map<string, FeeRow>();
  for (const fee of [...directFees, ...linkedFees]) feeMap.set(fee.id, fee);
  const feeRows = Array.from(feeMap.values()).sort((a, b) =>
    String(b.due_date).localeCompare(String(a.due_date))
  );

  // Riwayat pembayaran (satu baris = satu kwitansi).
  const feeIds = feeRows.map((fee) => fee.id);
  let paymentRows: PaymentRow[] = [];
  if (feeIds.length) {
    const { data } = await supabaseAdmin
      .from("payments")
      .select("id, fee_id, amount, method, paid_at, note, proof_path, status, review_note, receipt_no, created_at")
      .in("fee_id", feeIds)
      .order("created_at", { ascending: true })
      .limit(300) as { data: PaymentRow[] | null };
    paymentRows = data ?? [];
  }

  // Tanda tangan URL bukti transfer (bucket privat, berlaku 1 jam).
  const proofUrls = new Map<string, string>();
  await Promise.all(
    paymentRows
      .filter((row) => row.proof_path)
      .map(async (row) => {
        const { data } = await supabaseAdmin.storage
          .from("payment-proofs")
          .createSignedUrl(row.proof_path as string, 3600);
        if (data?.signedUrl) proofUrls.set(row.proof_path as string, data.signedUrl);
      })
  );

  // Pemakaian paket: pertemuan yang sudah memotong kuota ditandai di attendance.fee_id.
  const packageFeeIds = feeRows
    .filter((fee) => (fee.charge_mode ?? "MONTHLY") === "PACKAGE")
    .map((fee) => fee.id);
  const usedByFee = new Map<string, number>();
  if (packageFeeIds.length) {
    const { data: usedRows } = await supabaseAdmin
      .from("attendance")
      .select("fee_id")
      .in("fee_id", packageFeeIds) as { data: { fee_id: string | null }[] | null };
    for (const row of usedRows ?? []) {
      if (!row.fee_id) continue;
      usedByFee.set(row.fee_id, (usedByFee.get(row.fee_id) ?? 0) + 1);
    }
  }

  const paymentsByFee = new Map<string, PortalPayment[]>();
  for (const row of paymentRows) {
    const list = paymentsByFee.get(row.fee_id) ?? [];
    list.push({
      id: row.id,
      amount: Number(row.amount) || 0,
      method: row.method,
      paidAt: row.paid_at,
      note: row.note,
      status: row.status,
      reviewNote: row.review_note,
      receiptNo: row.receipt_no,
      proofUrl: row.proof_path ? proofUrls.get(row.proof_path) ?? null : null,
      createdAt: row.created_at,
    });
    paymentsByFee.set(row.fee_id, list);
  }

  const now = new Date();
  const fees: PortalFee[] = feeRows.map((fee) => {
    const amount = Number(fee.amount) || 0;
    const payments = paymentsByFee.get(fee.id) ?? [];
    const approvedPaid = payments
      .filter((row) => row.status === "APPROVED")
      .reduce((sum, row) => sum + row.amount, 0);
    const storedPaid = Number(fee.paid_amount) || 0;
    // Tagihan lama yang ditandai lunas guru mungkin belum punya paid_amount.
    const paidAmount = fee.status === "PAID"
      ? Math.max(storedPaid, approvedPaid, amount)
      : Math.max(storedPaid, approvedPaid);
    const chargeMode = fee.charge_mode ?? "MONTHLY";
    const quantity = Math.max(Number(fee.quantity) || 1, 1);
    return {
      id: fee.id,
      period: fee.period,
      periodLabel: formatPeriodLabel(fee.period),
      description: fee.description,
      amount,
      paidAmount,
      remaining: remainingAmount(amount, paidAmount),
      status: feeStatusFor(amount, paidAmount),
      dueDate: fee.due_date,
      overdueDays: feeStatusFor(amount, paidAmount) === "PAID" ? 0 : overdueDays(fee.due_date, now),
      invoiceNo: fee.invoice_no,
      receiptNo: fee.receipt_no,
      chargeMode,
      quantity,
      unitAmount: Number(fee.unit_amount) || 0,
      package: chargeMode === "PACKAGE" ? packageUsage(quantity, usedByFee.get(fee.id) ?? 0) : null,
      family: !fee.student_id,
      paidAt: fee.paid_at,
      payments,
    };
  });

  const { data: reportRows } = await supabaseAdmin
    .from("reports")
    .select("id, material, progress, homework, score, teacher_note, published_at, created_at, sessions(subject, start_at)")
    .eq("student_id", student.id)
    .not("published_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(30) as { data: ReportRow[] | null };

  const reports: PortalReport[] = (reportRows ?? []).map((row) => {
    const session = Array.isArray(row.sessions) ? row.sessions[0] : row.sessions;
    return {
      id: row.id,
      material: row.material,
      progress: row.progress,
      homework: row.homework,
      score: row.score,
      teacherNote: row.teacher_note,
      subject: session?.subject ?? null,
      sessionAt: session?.start_at ?? null,
      publishedAt: row.published_at,
      createdAt: row.created_at,
    };
  });

  // Jadwal: sesi privat langsung + sesi kelas grup tempat siswa terdaftar.
  const { data: memberRows } = await supabaseAdmin
    .from("class_members")
    .select("class_id")
    .eq("student_id", student.id)
    .eq("status", "ACTIVE") as { data: { class_id: string }[] | null };
  const classIds = Array.from(new Set((memberRows ?? []).map((row) => row.class_id)));

  const sessionSelect = "id, subject, start_at, status, class_id";
  const sixMonthsAgo = new Date(Date.now() - 180 * 86_400_000).toISOString();
  const directSessions = await supabaseAdmin
    .from("sessions")
    .select(sessionSelect)
    .eq("student_id", student.id)
    .gte("start_at", sixMonthsAgo)
    .order("start_at", { ascending: true })
    .limit(200) as { data: SessionRow[] | null };

  let classSessions: SessionRow[] = [];
  if (classIds.length) {
    const { data } = await supabaseAdmin
      .from("sessions")
      .select(sessionSelect)
      .in("class_id", classIds)
      .gte("start_at", sixMonthsAgo)
      .order("start_at", { ascending: true })
      .limit(200) as { data: SessionRow[] | null };
    classSessions = data ?? [];
  }

  const sessionMap = new Map<string, PortalSession>();
  for (const row of [...(directSessions.data ?? []), ...classSessions]) {
    sessionMap.set(row.id, {
      id: row.id,
      subject: row.subject,
      startAt: row.start_at,
      status: row.status,
      attendance: null,
      classId: row.class_id ?? null,
    });
  }

  const sessionIds = Array.from(sessionMap.keys());
  if (sessionIds.length) {
    const { data: attendanceRows } = await supabaseAdmin
      .from("attendance")
      .select("session_id, status")
      .eq("student_id", student.id)
      .in("session_id", sessionIds) as { data: { session_id: string; status: string }[] | null };
    for (const row of attendanceRows ?? []) {
      const session = sessionMap.get(row.session_id);
      if (session) session.attendance = row.status;
    }
  }

  const sessions = Array.from(sessionMap.values())
    .sort((a, b) => String(a.startAt).localeCompare(String(b.startAt)))
    .slice(0, 200);

  const settings = await loadSettings(supabaseAdmin, student.tenant_id);
  const bankNumber = settings?.bank_account_number?.trim() ?? "";
  const bankName = settings?.bank_name?.trim() ?? "";
  const bankHolder = settings?.bank_account_name?.trim() ?? "";

  const unpaidFees = fees.filter((fee) => fee.status !== "PAID");
  const summary = {
    unpaidAmount: unpaidFees.reduce((sum, fee) => sum + fee.remaining, 0),
    paidAmount: fees.reduce((sum, fee) => sum + fee.paidAmount, 0),
    unpaidCount: unpaidFees.length,
    overdueCount: unpaidFees.filter((fee) => fee.overdueDays > 0).length,
    packageRemaining: fees.reduce((sum, fee) => sum + (fee.package?.remaining ?? 0), 0),
  };

  return {
    ok: true,
    data: {
      now: now.toISOString(),
      student: {
        id: student.id,
        name: student.name,
        nickname: student.nickname,
        grade: student.grade,
        educationLevel: student.education_level,
        status: student.status,
        accessCode: student.access_code,
        parentName: student.parent_name,
        workspaceName: workspaceName(student.tenants),
        subjects,
      },
      teacher: {
        name: settings?.teacher_name ?? "",
        phone: settings?.phone ?? null,
        whatsapp: settings?.payment_whatsapp?.trim() || settings?.phone || null,
        paymentInstructions: settings?.payment_instructions ?? null,
        bank: bankNumber
          ? { name: bankName, number: bankNumber, holder: bankHolder }
          : null,
      },
      summary,
      fees,
      reports,
      sessions,
    },
  };
}
