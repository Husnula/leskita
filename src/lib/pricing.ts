// Katalog tarif les (Fase A). Nominal & tipe tetap disalin ke students.fee_amount/fee_type
// sebagai snapshot, jadi mengubah tarif tidak mengubah tagihan yang sudah ada.

export type BillingType = "MONTHLY" | "PER_SESSION";
export type AppliesTo = "INDIVIDUAL" | "GROUP" | "ANY";
export type GroupBilling = "PER_STUDENT" | "SPLIT_EQUAL";

export type PricingPlan = {
  id: string;
  name: string;
  billing_type: BillingType;
  amount: number;
  sessions_included: number | null;
  applies_to: AppliesTo;
  group_billing: GroupBilling;
  is_active: boolean;
};

export const BILLING_LABEL: Record<BillingType, string> = {
  MONTHLY: "Bulanan",
  PER_SESSION: "Per sesi",
};

export const APPLIES_LABEL: Record<AppliesTo, string> = {
  INDIVIDUAL: "Individu",
  GROUP: "Grup",
  ANY: "Individu & grup",
};

export const GROUP_BILLING_LABEL: Record<GroupBilling, string> = {
  PER_STUDENT: "Per anak",
  SPLIT_EQUAL: "Patungan (dibagi rata)",
};

export const planFeeLabel = (plan?: PricingPlan | null) =>
  plan
    ? `Tarif Les ${plan.billing_type === "MONTHLY" ? "Bulanan" : "per Sesi"} (Rp)`
    : "Tarif Les (Rp)";

export const planSummary = (plan: PricingPlan) => {
  const parts = [BILLING_LABEL[plan.billing_type], APPLIES_LABEL[plan.applies_to]];
  if (plan.sessions_included) parts.push(`${plan.sessions_included} sesi`);
  if (plan.applies_to !== "INDIVIDUAL") parts.push(GROUP_BILLING_LABEL[plan.group_billing]);
  return parts.join(" · ");
};
