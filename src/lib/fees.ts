// Logika pembuatan tagihan (Fase B & C).
// Tagihan tetap PER SISWA, tetapi nominalnya mengikuti tarif katalog:
//   - PER_STUDENT : nominal tarif (atau nominal khusus siswa)
//   - SPLIT_EQUAL : total tarif dibagi rata jumlah siswa aktif di tarif itu
//   - PER_SESSION : satu tagihan per periode dari absensi (jumlah hadir × tarif)
// Ditambah: potongan tetap per siswa dan prorate bulan pertama (opsional per guru).

import { formatRupiah } from "./format";
import { nextPackageDecision, normalizePackageSessions, type PackageFeeRow } from "./billing";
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

/** Tarif peserta kelas grup (class_members) yang ikut ditagih. */
export type ClassFeeRow = {
  class_id: string;
  class_name?: string | null;
  subject?: string | null;
  fee_type?: string | null;
  fee_amount?: number | null;
  billing_timing?: string | null;
  package_sessions?: number | null;
};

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
  enrollments?: Map<string, SubjectFeeRow[]>,
  classFees?: Map<string, ClassFeeRow[]>
) {
  const planById = new Map(plans.map((p) => [p.id, p]));
  const drafts: MonthlyDraft[] = [];
  const skipped: { perSession: DraftNote[]; noFee: DraftNote[]; existing: DraftNote[] } = {
    perSession: [],
    noFee: [],
    existing: [],
  };

  for (const s of students) {
    const privateRows = enrollments?.get(s.id) ?? [];
    const groupRows = classFees?.get(s.id) ?? [];
    const hasRegistration = privateRows.length > 0 || groupRows.length > 0;
    // Mapel paket (bayar di awal) tidak ikut tagihan bulanan — ditagih per paket.
    const privateMonthly = privateRows.filter((row) => row.fee_type !== "PER_SESSION" && row.billing_timing !== "PREPAID");
    const privatePackage = privateRows.filter((row) => row.billing_timing === "PREPAID");
    const groupMonthly = groupRows.filter((row) => row.fee_type !== "PER_SESSION" && row.billing_timing !== "PREPAID");
    const groupPackage = groupRows.filter((row) => row.billing_timing === "PREPAID");
    const plan = s.pricing_plan_id ? planById.get(s.pricing_plan_id) ?? null : null;
    const billingType = plan?.billing_type ?? s.fee_type ?? "MONTHLY";

    // Mapel/kelas per sesi tidak ditagih di jalur bulanan (ditagih dari absensi).
    if (hasRegistration ? privateMonthly.length === 0 && groupMonthly.length === 0 : billingType === "PER_SESSION") {
      skipped.perSession.push({
        student: s.name,
        reason: privatePackage.length || groupPackage.length ? "paket pertemuan" : "tarif per sesi",
      });
      continue;
    }

    let amount = 0;
    const parts: string[] = ["Les Bulanan"];

    if (hasRegistration) {
      const names: string[] = [];

      // Mapel privat bulanan: satu siswa boleh lebih dari satu mapel.
      for (const row of privateMonthly) {
        const rowPlan = row.pricing_plan_id ? planById.get(row.pricing_plan_id) ?? null : null;
        let rowAmount = Number(row.fee_amount) || 0;
        if (rowPlan) {
          rowAmount = rowPlan.group_billing === "SPLIT_EQUAL" && rowPlan.applies_to !== "INDIVIDUAL"
            ? splitShare(Number(rowPlan.amount) || rowAmount, planUsage.get(rowPlan.id) ?? 1)
            : Number(rowPlan.amount) || rowAmount;
        }
        amount += rowAmount;
        const subject = (row.subject ?? "").trim();
        if (subject) names.push(subject);
      }

      // Kelas grup bulanan: tarif per peserta dari class_members.
      for (const row of groupMonthly) {
        amount += Math.max(Number(row.fee_amount) || 0, 0);
        const label = (row.class_name ?? row.subject ?? "").trim();
        if (label) names.push(label);
      }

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

export type AttendanceChargeRow = { id: string; student_id: string; subject: string | null; charge_amount?: number | null };

const normalizedSubject = (value: string | null | undefined) => (value ?? "").trim().toLowerCase();

/** Mapel yang dibayar sebagai paket tidak ditagih per sesi lagi. */
export function isPackageSubject(rows: SubjectFeeRow[] | undefined | null, subject: string | null | undefined) {
  const key = normalizedSubject(subject);
  return (rows ?? []).some(
    (row) => row.billing_timing === "PREPAID" && normalizedSubject(row.subject) === key
  );
}

/**
 * Tagihan per sesi dari absensi, dihitung PER MAPEL (Fase F).
 * Mapel bulanan tidak ikut ditagih di sini, jadi satu siswa boleh punya
 * campuran mapel bulanan + per sesi tanpa dobel tagih.
 *
 * Nominal yang sudah tertulis di baris absensi (charge_amount) dipakai lebih
 * dulu — begitulah tarif kelas grup (class_members) ikut terpakai, dan tarif
 * yang berlaku saat pertemuan tidak berubah walau tarif diedit belakangan.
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
    // Mapel paket: pertemuan memotong kuota paket, bukan jadi tagihan sesi baru.
    if (isPackageSubject(enrollments.get(student.id), row.subject)) continue;
    const stored = Math.max(Math.round(Number(row.charge_amount) || 0), 0);
    const unit = stored > 0
      ? { isPerSession: true, unitAmount: stored }
      : subjectUnitPrice(enrollments.get(student.id), row.subject, student);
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

// ---------------------------------------------------------------------------
// Paket pertemuan (bayar di awal, PREPAID).
// Satu paket = satu tagihan berisi `quantity` pertemuan × tarif per pertemuan.
// ---------------------------------------------------------------------------

export type PackageDraft = {
  student_id: string;
  student_name: string;
  subject: string;
  quota: number;
  unit_amount: number;
  amount: number;
  description: string;
};

/** Kunci pencarian paket per siswa + mapel (mapel disamakan tanpa beda huruf besar). */
export function packageKey(studentId: string, subject: string | null | undefined) {
  return `${studentId}|${normalizedSubject(subject)}`;
}

/**
 * Putuskan paket mana yang perlu diterbitkan:
 *   - belum ada paket / paket lama habis & lunas -> terbitkan paket baru
 *   - paket masih tersisa atau belum lunas        -> lewati dengan alasan
 *
 * `packagesByKey` berisi semua tagihan PACKAGE per siswa+mapel (urut bebas),
 * `usedByFee` = jumlah pertemuan yang sudah memotong tiap paket.
 */
export function buildPackageDrafts(
  students: StudentRow[],
  enrollments: Map<string, SubjectFeeRow[]>,
  packagesByKey: Map<string, PackageFeeRow[]>,
  usedByFee: Map<string, number>
) {
  const drafts: PackageDraft[] = [];
  const skipped: DraftNote[] = [];

  for (const student of students) {
    for (const row of enrollments.get(student.id) ?? []) {
      if (row.billing_timing !== "PREPAID") continue;
      const subject = (row.subject ?? "").trim();
      if (!subject) continue;

      const quota = normalizePackageSessions(row.package_sessions ?? 8);
      const unitAmount = Math.max(Math.round(Number(row.fee_amount) || 0), 0);
      const history = (packagesByKey.get(packageKey(student.id, subject)) ?? [])
        .slice()
        .sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""));
      const latest = history[history.length - 1] ?? null;
      const used = latest ? usedByFee.get(latest.id) ?? 0 : 0;
      const decision = nextPackageDecision(latest, used, quota, unitAmount);

      if (decision.action !== "create") {
        skipped.push({ student: student.name, reason: `${subject}: ${decision.reason}` });
        continue;
      }

      const gross = unitAmount * decision.quota;
      const amount = applyDiscount(gross, student.discount_amount);
      let description = `Paket ${subject} — ${decision.quota} pertemuan × ${formatRupiah(unitAmount)}`;
      if (amount !== gross) description += ` · potongan ${formatRupiah(gross - amount)}`;

      drafts.push({
        student_id: student.id,
        student_name: student.name,
        subject,
        quota: decision.quota,
        unit_amount: unitAmount,
        amount,
        description,
      });
    }
  }

  return { drafts, skipped };
}
