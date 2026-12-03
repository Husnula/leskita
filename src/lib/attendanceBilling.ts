export function getMonthIsoBounds(period: string) {
  const [y, m] = period.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0) - 7 * 3600 * 1000);
  const end = new Date(Date.UTC(y, m, 1, 0, 0, 0) - 7 * 3600 * 1000);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export function computeDueDate(period: string, defaultDueDay?: number | null) {
  const dueDay = Math.min(Math.max(Number(defaultDueDay) || 10, 1), 28);
  const todayJakarta = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const candidate = `${period}-${String(dueDay).padStart(2, "0")}`;
  return candidate < todayJakarta ? todayJakarta : candidate;
}

export function resolvePerSessionUnit(
  student: { fee_type: string; fee_amount: number },
  plan?: { billing_type: string; amount: number } | null
) {
  const billingType = plan?.billing_type ?? student.fee_type;
  if (billingType !== "PER_SESSION") return { isPerSession: false, unitAmount: 0 };
  const unitAmount = plan ? Number(plan.amount) || 0 : Number(student.fee_amount) || 0;
  return { isPerSession: unitAmount > 0, unitAmount };
}
