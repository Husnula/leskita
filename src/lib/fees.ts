// Logika pembuatan tagihan bulanan (Fase B).
// Tagihan tetap PER SISWA, tetapi nominalnya mengikuti tarif katalog:
//   - PER_STUDENT : nominal tarif (atau nominal khusus siswa)
//   - SPLIT_EQUAL : total tarif dibagi rata jumlah siswa aktif di tarif itu
//   - PER_SESSION : dilewati (ditagih dari kehadiran, Fase C)

export type StudentRow = {
  id: string;
  name: string;
  fee_amount: number | null;
  fee_type: string | null;
  pricing_plan_id: string | null;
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

/** Bagi total tarif patungan; pembulatan ke atas supaya guru tidak kurang terima. */
export function splitShare(total: number, memberCount: number) {
  if (memberCount <= 1) return total;
  return Math.ceil(total / memberCount);
}

export function buildMonthlyDrafts(
  students: StudentRow[],
  plans: PlanRow[],
  planUsage: Map<string, number>,
  existingIds: Set<string>
) {
  const planById = new Map(plans.map((p) => [p.id, p]));
  const drafts: MonthlyDraft[] = [];
  const skipped: { perSession: DraftNote[]; noFee: DraftNote[]; existing: DraftNote[] } = {
    perSession: [],
    noFee: [],
    existing: [],
  };

  for (const s of students) {
    const plan = s.pricing_plan_id ? planById.get(s.pricing_plan_id) ?? null : null;
    const billingType = plan?.billing_type ?? s.fee_type ?? "MONTHLY";

    if (billingType === "PER_SESSION") {
      skipped.perSession.push({ student: s.name, reason: "tarif per sesi" });
      continue;
    }

    let amount = Number(s.fee_amount) || 0;
    let description = "Les Bulanan";

    if (plan) {
      description += ` — ${plan.name}`;
      if (plan.group_billing === "SPLIT_EQUAL" && plan.applies_to !== "INDIVIDUAL") {
        const members = planUsage.get(plan.id) ?? 1;
        amount = splitShare(Number(plan.amount) || amount, members);
        description += ` (patungan ${members} anak)`;
      } else {
        amount = Number(plan.amount) || amount;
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

    drafts.push({ student_id: s.id, student_name: s.name, amount, description });
  }

  return { drafts, skipped };
}
