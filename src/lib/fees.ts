// Logika pembuatan tagihan (Fase B & C).
// Tagihan tetap PER SISWA, tetapi nominalnya mengikuti tarif katalog:
//   - PER_STUDENT : nominal tarif (atau nominal khusus siswa)
//   - SPLIT_EQUAL : total tarif dibagi rata jumlah siswa aktif di tarif itu
//   - PER_SESSION : satu tagihan per periode dari absensi (jumlah hadir × tarif)
// Ditambah: potongan tetap per siswa dan prorate bulan pertama (opsional per guru).

import { formatRupiah } from "./format";
import { subjectUnitPrice, type SubjectFeeRow } from "./students";

export type StudentRow = {
  id: string;
  name: string;
  fee_amount: number | null;
  fee_type: string | null;
  pricing_plan_id: string | null;
  discount_amount?: number | null;
  start_date?: string | null;
};

export type PlanRow = {
  id: string;
  name: string;
  amount: number | null;
  billing_type: string;
  group_billing: string;
  applies_to: string;
};

export type DraftNote = { student: string; reason: string };

export type MonthlyDraft = {
  student_id: string;
  student_name: string;
  amount: number;
  description: string;
};

export type PerSessionDraft = {
  student_id: string;
  student_name: string;
  amount: number;
  description: string;
  quantity: number;
  unit_amount: number;
  /** Nominal sebelum potongan — dipakai saat digabung ke tagihan bulanan. */
  gross?: number;
  /** Baris absensi yang ikut ditagih, supaya bisa ditandai fee_id. */
  attendance_ids?: string[];
};

/** Bagi total tarif patungan; pembulatan ke atas supaya guru tidak kurang terima. */
export function splitShare(total: number, memberCount: number) {
  if (memberCount <= 1) return total;
  return Math.ceil(total / memberCount);
}

/** Potongan tidak pernah membuat tagihan negatif. */
export function applyDiscount(amount: number, discount?: number | null) {
  return Math.max(Math.round(amount - (Number(discount) || 0)), 0);
}

export function daysInMonth(period: string) {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * Prorate bulan pertama: siswa yang mulai tanggal 10 hanya ditagih sisa hari
 * (tanggal 10 s/d akhir bulan). Siswa yang mulai bulan berikutnya tidak ditagih.
 */
export function prorateAmount(amount: number, period: string, startDate?: string | null) {
  if (!startDate) return amount;
  const start = startDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return amount;

  const total = daysInMonth(period);
  const monthStart = `${period}-01`;
  const monthEnd = `${period}-${String(total).padStart(2, "0")}`;

  if (start <= monthStart) return amount;
  if (start > monthEnd) return 0;

  const startDay = Number(start.slice(8, 10));
  const remaining = total - startDay + 1;
  return Math.round((amount * remaining) / total);
}

export function buildMonthlyDrafts(
  students: StudentRow[],
  plans: PlanRow[],
  planUsage: Map<string, number>,
  existingIds: Set<string>,
  options: { period: string; prorate?: boolean } = { period: "" },
  enrollments?: Map<string, SubjectFeeRow[]>
) {
  const planById = new Map(plans.map((p) => [p.id, p]));
  const drafts: MonthlyDraft[] = [];
  const skipped: { perSession: DraftNote[]; noFee: DraftNote[]; existing: DraftNote[] } = {
    perSession: [],
    noFee: [],
    existing: [],
  };

  for (const s of students) {
    const enrollmentRows = enrollments?.get(s.id) ?? [];
    const hasEnrollments = enrollmentRows.length > 0;
    const monthlyRows = enrollmentRows.filter((row) => row.fee_type !== "PER_SESSION");
    const plan = s.pricing_plan_id ? planById.get(s.pricing_plan_id) ?? null : null;
    const billingType = plan?.billing_type ?? s.fee_type ?? "MONTHLY";

    // Mapel per sesi tidak ditagih di jalur bulanan (ditagih dari absensi).
    if (hasEnrollments ? monthlyRows.length === 0 : billingType === "PER_SESSION") {
      skipped.perSession.push({ student: s.name, reason: "tarif per sesi" });
      continue;
    }

    let amount = 0;
    const parts: string[] = ["Les Bulanan"];

    if (hasEnrollments) {
      // Satu siswa bisa punya beberapa mapel bulanan — jumlahkan semuanya.
      for (const row of monthlyRows) {
        const rowPlan = row.pricing_plan_id ? planById.get(row.pricing_plan_id) ?? null : null;
        let rowAmount = Number(row.fee_amount) || 0;
        if (rowPlan) {
          rowAmount = rowPlan.group_billing === "SPLIT_EQUAL" && rowPlan.applies_to !== "INDIVIDUAL"
            ? splitShare(Number(rowPlan.amount) || rowAmount, planUsage.get(rowPlan.id) ?? 1)
            : Number(rowPlan.amount) || rowAmount;
        }
        amount += rowAmount;
      }
      const names = monthlyRows.map((row) => (row.subject ?? "").trim()).filter(Boolean);
      if (names.length) parts.push(`— ${names.join(", ")}`);
    } else {
      // Data lama tanpa pendaftaran mapel: pakai snapshot siswa + tarif katalog.
      amount = Number(s.fee_amount) || 0;
      if (plan) {
        parts.push(`— ${plan.name}`);
        if (plan.group_billing === "SPLIT_EQUAL" && plan.applies_to !== "INDIVIDUAL") {
          const members = planUsage.get(plan.id) ?? 1;
          amount = splitShare(Number(plan.amount) || amount, members);
          parts.push(`(patungan ${members} anak)`);
        } else {
          amount = Number(plan.amount) || amount;
        }
      }
    }

    if (amount <= 0) {
      skipped.noFee.push({ student: s.name, reason: "tarif belum diisi" });
      continue;
    }

    if (existingIds.has(s.id)) {
      skipped.existing.push({ student: s.name, reason: "sudah ada tagihan periode ini" });
      continue;
    }

    if (options.prorate && options.period) {
      const beforeProrate = amount;
      const prorated = prorateAmount(amount, options.period, s.start_date);
      if (prorated <= 0) {
        skipped.noFee.push({ student: s.name, reason: "mulai bulan depan" });
        continue;
      }
      if (prorated !== amount) {
        amount = prorated;
        parts.push(`(prorate ${formatRupiah(prorated)} dari ${formatRupiah(beforeProrate)})`);
      }
    }

    const discount = Number(s.discount_amount) || 0;
    if (discount > 0) {
      amount = applyDiscount(amount, discount);
      parts.push(`· potongan ${formatRupiah(discount)}`);
    }

    if (amount <= 0) {
      skipped.noFee.push({ student: s.name, reason: "tertutup potongan" });
      continue;
    }

    drafts.push({ student_id: s.id, student_name: s.name, amount, description: parts.join(" ") });
  }

  return { drafts, skipped };
}

/**
 * Tagihan per pertemuan dari absensi. `billableCounts` berisi jumlah absensi
 * yang belum pernah ditagih untuk tiap siswa pada periode ini.
 */
export function buildPerSessionDrafts(
  students: StudentRow[],
  plans: PlanRow[],
  billableCounts: Map<string, number>
) {
  const planById = new Map(plans.map((p) => [p.id, p]));
  const drafts: PerSessionDraft[] = [];
  const skipped: DraftNote[] = [];

  for (const s of students) {
    const count = billableCounts.get(s.id) ?? 0;
    if (count <= 0) continue;

    const plan = s.pricing_plan_id ? planById.get(s.pricing_plan_id) ?? null : null;
    const billingType = plan?.billing_type ?? s.fee_type ?? "MONTHLY";
    if (billingType !== "PER_SESSION") continue;

    const unit = Number(plan?.amount) || Number(s.fee_amount) || 0;
    if (unit <= 0) {
      skipped.push({ student: s.name, reason: "tarif per sesi belum diisi" });
      continue;
    }

    const gross = unit * count;
    const discount = Number(s.discount_amount) || 0;
    const amount = applyDiscount(gross, discount);

    let description = `Les per sesi — ${count} pertemuan × ${formatRupiah(unit)}`;
    if (plan) description += ` (${plan.name})`;
    if (discount > 0) description += ` · potongan ${formatRupiah(discount)}`;

    drafts.push({
      student_id: s.id,
      student_name: s.name,
      amount,
      description,
      quantity: count,
      unit_amount: unit,
    });
  }

  return { drafts, skipped };
}

export type AttendanceChargeRow = { id: string; student_id: string; subject: string | null };

/**
 * Tagihan per sesi dari absensi, dihitung PER MAPEL (Fase F).
 * Mapel bulanan tidak ikut ditagih di sini, jadi satu siswa boleh punya
 * campuran mapel bulanan + per sesi tanpa dobel tagih.
 */
export function buildPerSessionDraftsBySubject(
  students: StudentRow[],
  enrollments: Map<string, SubjectFeeRow[]>,
  rows: AttendanceChargeRow[]
) {
  const studentById = new Map(students.map((s) => [s.id, s]));
  const acc = new Map<
    string,
    { quantity: number; gross: number; ids: string[]; subjects: Map<string, number> }
  >();

  for (const row of rows) {
    const student = studentById.get(row.student_id);
    if (!student) continue;
    const unit = subjectUnitPrice(enrollments.get(student.id), row.subject, student);
    if (!unit.isPerSession) continue;

    const entry = acc.get(student.id) ?? { quantity: 0, gross: 0, ids: [], subjects: new Map<string, number>() };
    entry.quantity += 1;
    entry.gross += unit.unitAmount;
    entry.ids.push(row.id);
    const subjectName = (row.subject ?? "").trim() || "Les";
    entry.subjects.set(subjectName, (entry.subjects.get(subjectName) ?? 0) + 1);
    acc.set(student.id, entry);
  }

  const drafts: PerSessionDraft[] = [];
  const skipped: DraftNote[] = [];

  // Iterasi students supaya urutan hasil stabil.
  for (const student of students) {
    const entry = acc.get(student.id);
    if (!entry || entry.quantity === 0) continue;

    const discount = Number(student.discount_amount) || 0;
    const amount = applyDiscount(entry.gross, discount);
    if (entry.gross <= 0) continue;

    const subjectText = Array.from(entry.subjects, ([name, count]) =>
      count > 1 ? `${name} ${count}×` : name
    ).join(", ");
    let description = `Les per sesi — ${entry.quantity} pertemuan (${subjectText})`;
    if (discount > 0) description += ` · potongan ${formatRupiah(discount)}`;

    drafts.push({
      student_id: student.id,
      student_name: student.name,
      amount,
      description,
      quantity: entry.quantity,
      unit_amount: Math.round(entry.gross / entry.quantity),
      gross: entry.gross,
      attendance_ids: entry.ids,
    });

    if (amount <= 0) skipped.push({ student: student.name, reason: "tertutup potongan" });
  }

  return { drafts, skipped };
}

/**
 * Siswa dengan mapel bulanan + per sesi tetap mendapat SATU tagihan per periode.
 * Nominal sesi digabung ke draft bulanan; draft sesi yang tersisa berdiri sendiri.
 */
export function mergePerSessionIntoMonthly(monthly: MonthlyDraft[], perSession: PerSessionDraft[]) {
  const remaining: PerSessionDraft[] = [];
  for (const draft of perSession) {
    const target = monthly.find((m) => m.student_id === draft.student_id);
    if (!target) {
      remaining.push(draft);
      continue;
    }
    const add = draft.gross ?? draft.amount;
    target.amount += add;
    target.description += ` + ${draft.quantity} sesi ${formatRupiah(add)}`;
  }
  return remaining;
}
