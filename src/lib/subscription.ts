// Sumber tunggal untuk info masa aktif & kuota tenant.
// Admin, panel guru, layout, dan settings memakai fungsi ini supaya angkanya tidak beda antar halaman.

export const EXPIRY_WARNING_DAYS = 7;

export type PlanInfo = {
  name: string;
  student_limit: number;
  monthly_price?: number | null;
};

export type SubscriptionSource = {
  status: string;
  plan_id?: string | null;
  trial_end: string | null;
  subscription_end: string | null;
  extra_students?: number | null;
  plan?: PlanInfo | null;
};

export type SubscriptionInfo = {
  isTrial: boolean;
  rawEnd: string | null;
  daysLeft: number | null;
  isExpired: boolean;
  isExpiringSoon: boolean;
  planName: string;
  planLimit: number;
  extraStudents: number;
  /** Batas total siswa = limit paket + tambahan blok dari admin. */
  quotaLimit: number;
  /** false kalau tenant belum punya tanggal berakhir sama sekali. */
  hasEnd: boolean;
};

export function getSubscriptionInfo(t: SubscriptionSource): SubscriptionInfo {
  const isTrial = t.status === "TRIAL";
  const rawEnd = isTrial ? t.trial_end : t.subscription_end || t.trial_end;
  const daysLeft = rawEnd ? Math.ceil((new Date(rawEnd).getTime() - Date.now()) / 86400000) : null;
  const isExpired = t.status === "SUSPENDED" || (daysLeft !== null && daysLeft < 0);
  const isExpiringSoon = !isExpired && daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS;
  const planLimit = Number(t.plan?.student_limit) || 5;
  const extraStudents = Number(t.extra_students) || 0;

  return {
    isTrial,
    rawEnd,
    daysLeft,
    isExpired,
    isExpiringSoon,
    planName: t.plan?.name || (isTrial ? "Coba Gratis" : "Tanpa Paket"),
    planLimit,
    extraStudents,
    quotaLimit: planLimit + extraStudents,
    hasEnd: Boolean(rawEnd),
  };
}

export function formatSubscriptionDate(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDaysLeft(days: number | null) {
  if (days === null) return "";
  if (days < 0) return `lewat ${Math.abs(days)} hari`;
  if (days === 0) return "berakhir hari ini";
  return `sisa ${days} hari`;
}

export type QuotaInfo = {
  used: number;
  limit: number;
  remaining: number;
  percent: number;
  isFull: boolean;
  isNearlyFull: boolean;
};

/** Kuota dihitung dari SEMUA siswa (aktif maupun nonaktif) — siswa keluar tetap memakai jatah. */
export function getQuotaInfo(used: number, limit: number): QuotaInfo {
  const safeLimit = limit > 0 ? limit : 0;
  const remaining = Math.max(safeLimit - used, 0);
  const percent = safeLimit === 0 ? 100 : Math.min(Math.round((used / safeLimit) * 100), 100);
  return {
    used,
    limit: safeLimit,
    remaining,
    percent,
    isFull: safeLimit > 0 && used >= safeLimit,
    isNearlyFull: safeLimit > 0 && used / safeLimit >= 0.8,
  };
}

/** Query siswa per tenant untuk menghitung pemakaian kuota. */
export type StudentTenantRef = { tenant_id: string };
