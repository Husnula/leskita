// Sumber tunggal untuk info masa aktif & kuota tenant.
// Admin, panel guru, layout, dan settings memakai fungsi ini supaya angkanya tidak beda antar halaman.

export const EXPIRY_WARNING_DAYS = 7;
/** Masa tenggang setelah tanggal berakhir: akses tulis masih penuh selama 3 hari. */
export const GRACE_DAYS = 3;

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
  /** Sudah lewat tanggal berakhir (termasuk saat masih masa tenggang). */
  isPastEnd: boolean;
  /** Dalam masa tenggang: lewat tanggal tapi masih punya akses penuh. */
  inGrace: boolean;
  /** Sisa hari masa tenggang (0 kalau tidak sedang tenggang). */
  graceDaysLeft: number;
  /** Benar-benar terkunci / mode baca saja. */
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
  const isSuspended = t.status === "SUSPENDED";
  const isPastEnd = daysLeft !== null && daysLeft < 0;
  const inGrace = !isSuspended && isPastEnd && (daysLeft as number) >= -GRACE_DAYS;
  const isExpired = isSuspended || (isPastEnd && (daysLeft as number) < -GRACE_DAYS);
  const isExpiringSoon = !isExpired && daysLeft !== null && daysLeft <= EXPIRY_WARNING_DAYS;
  const planLimit = Number(t.plan?.student_limit) || 5;
  const extraStudents = Number(t.extra_students) || 0;

  return {
    isTrial,
    rawEnd,
    daysLeft,
    isPastEnd,
    inGrace,
    graceDaysLeft: inGrace ? GRACE_DAYS + (daysLeft as number) : 0,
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
