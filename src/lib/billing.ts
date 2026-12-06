// Aturan billing portal: status tagihan, sisa, paket pertemuan, dan nomor kwitansi.
// Semua fungsi murni supaya mudah diuji dan dipakai API maupun UI.

export const BILLING_TIMINGS = ["ARREAR", "PREPAID"] as const;
export type BillingTiming = (typeof BILLING_TIMINGS)[number];

export const CHARGE_MODES = ["MONTHLY", "SESSION", "PACKAGE"] as const;
export type ChargeMode = (typeof CHARGE_MODES)[number];

export const PAYMENT_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function isBillingTiming(value: unknown): value is BillingTiming {
  return typeof value === "string" && (BILLING_TIMINGS as readonly string[]).includes(value);
}

export function isChargeMode(value: unknown): value is ChargeMode {
  return typeof value === "string" && (CHARGE_MODES as readonly string[]).includes(value);
}

/** Mode bayar dari input bebas; default lama = les dulu baru bayar. */
export function normalizeBillingTiming(value: unknown): BillingTiming {
  return isBillingTiming(value) ? value : "ARREAR";
}

/** Jumlah pertemuan paket yang wajar (1–60). */
export function normalizePackageSessions(value: unknown, fallback = 8) {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num) || num < 1) return fallback;
  return Math.min(num, 60);
}

export type FeeStatus = "UNPAID" | "PARTIAL" | "PAID";

/**
 * Status tagihan dari nominal & yang sudah dibayar.
 * Tagihan Rp0 dianggap lunas supaya tidak muncul sebagai tunggakan.
 */
export function feeStatusFor(amount: number, paidAmount: number): FeeStatus {
  const total = Math.max(Number(amount) || 0, 0);
  const paid = Math.max(Number(paidAmount) || 0, 0);
  if (total <= 0) return "PAID";
  if (paid >= total) return "PAID";
  if (paid > 0) return "PARTIAL";
  return "UNPAID";
}

/** Sisa yang masih harus dibayar (tidak pernah negatif). */
export function remainingAmount(amount: number, paidAmount: number) {
  return Math.max(Math.max(Number(amount) || 0, 0) - Math.max(Number(paidAmount) || 0, 0), 0);
}

const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** "2026-12" -> "Desember 2026". Format lain dikembalikan apa adanya. */
export function formatPeriodLabel(period: string | null | undefined) {
  const value = (period ?? "").trim();
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return value || "-";
  const month = Number(match[2]);
  if (month < 1 || month > 12) return value;
  return `${MONTHS[month - 1]} ${match[1]}`;
}

/** Selisih hari lewat jatuh tempo (0 kalau belum lewat). */
export function overdueDays(dueDate: string | null | undefined, now: Date = new Date()) {
  const value = (dueDate ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 0;
  const due = new Date(`${value}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (Number.isNaN(due.getTime())) return 0;
  const diff = Math.floor((today.getTime() - due.getTime()) / 86_400_000);
  return diff > 0 ? diff : 0;
}

export type PackageUsage = { quota: number; used: number; remaining: number };

/**
 * Pemakaian paket pertemuan. Kuota 0 berarti bukan paket (null).
 * Sisa tidak pernah negatif walau pertemuan melebihi kuota.
 */
export function packageUsage(quota: number | null | undefined, used: number | null | undefined): PackageUsage | null {
  const total = Math.round(Number(quota) || 0);
  if (total < 1) return null;
  const consumed = Math.max(Math.round(Number(used) || 0), 0);
  return { quota: total, used: consumed, remaining: Math.max(total - consumed, 0) };
}

const RECEIPT_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Nomor kwitansi unik per pembayaran, mis. "KW-20261206-7K2M". */
export function generateReceiptNo(date: Date = new Date(), random?: () => number) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const rand = random ?? Math.random;
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += RECEIPT_ALPHABET[Math.floor(rand() * RECEIPT_ALPHABET.length) % RECEIPT_ALPHABET.length];
  }
  return `KW-${y}${m}${d}-${suffix}`;
}

/** Nomor kwitansi cadangan kalau terjadi tabrakan (unique index di database). */
export function generateReceiptNoAttempt(date: Date, attempt: number, random?: () => number) {
  if (attempt <= 0) return generateReceiptNo(date, random);
  const base = generateReceiptNo(date, random);
  return `${base}${attempt}`;
}

/** Label mode bayar untuk UI. */
export function billingTimingLabel(timing: string | null | undefined) {
  return normalizeBillingTiming(timing) === "PREPAID" ? "Bayar di awal (paket)" : "Bayar di akhir";
}

export type PackageFeeRow = {
  id: string;
  subject: string | null;
  quantity: number | null;
  status: string;
  created_at: string | null;
};

export type PackageDecision =
  | { action: "create"; quota: number }
  | { action: "wait"; reason: string }
  | { action: "blocked"; reason: string }
  | { action: "skip"; reason: string };

/**
 * Kapan paket pertemuan berikutnya boleh diterbitkan:
 *   - belum ada paket            -> terbitkan
 *   - kuota lama belum habis     -> tunggu
 *   - kuota habis tapi belum lunas -> tahan (jangan menumpuk utang)
 *   - kuota habis & sudah lunas  -> terbitkan paket baru
 */
export function nextPackageDecision(
  latest: PackageFeeRow | null,
  used: number,
  packageSessions: number,
  unitAmount: number
): PackageDecision {
  const quota = normalizePackageSessions(packageSessions);
  if (!Number.isFinite(Number(unitAmount)) || Number(unitAmount) <= 0) {
    return { action: "skip", reason: "tarif mapel belum diisi" };
  }
  if (!latest) return { action: "create", quota };

  const total = Math.max(Math.round(Number(latest.quantity) || quota), 1);
  const consumed = Math.max(Math.round(Number(used) || 0), 0);
  if (consumed < total) {
    return { action: "wait", reason: `paket masih tersisa ${total - consumed} pertemuan` };
  }
  if (latest.status !== "PAID") {
    return { action: "blocked", reason: "paket sebelumnya belum lunas" };
  }
  return { action: "create", quota };
}
