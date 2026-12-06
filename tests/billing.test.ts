import { describe, it, expect } from "vitest";
import {
  billingTimingLabel,
  feeStatusFor,
  formatPeriodLabel,
  generateReceiptNo,
  normalizeBillingTiming,
  normalizePackageSessions,
  overdueDays,
  packageUsage,
  remainingAmount,
} from "../src/lib/billing";

describe("feeStatusFor", () => {
  it("belum bayar, parsial, dan lunas", () => {
    expect(feeStatusFor(500000, 0)).toBe("UNPAID");
    expect(feeStatusFor(500000, 200000)).toBe("PARTIAL");
    expect(feeStatusFor(500000, 500000)).toBe("PAID");
    expect(feeStatusFor(500000, 700000)).toBe("PAID");
  });
  it("tagihan nol dianggap lunas", () => {
    expect(feeStatusFor(0, 0)).toBe("PAID");
  });
});

describe("remainingAmount", () => {
  it("tidak pernah negatif", () => {
    expect(remainingAmount(500000, 200000)).toBe(300000);
    expect(remainingAmount(500000, 800000)).toBe(0);
    expect(remainingAmount(0, 0)).toBe(0);
  });
});

describe("formatPeriodLabel", () => {
  it("menerjemahkan periode YYYY-MM", () => {
    expect(formatPeriodLabel("2026-12")).toBe("Desember 2026");
    expect(formatPeriodLabel("2026-01")).toBe("Januari 2026");
  });
  it("format lain dibiarkan", () => {
    expect(formatPeriodLabel("Paket 8 pertemuan")).toBe("Paket 8 pertemuan");
    expect(formatPeriodLabel(null)).toBe("-");
  });
});

describe("overdueDays", () => {
  it("menghitung keterlambatan dari tengah malam lokal", () => {
    const now = new Date(2026, 11, 6, 15, 30);
    expect(overdueDays("2026-12-01", now)).toBe(5);
    expect(overdueDays("2026-12-06", now)).toBe(0);
    expect(overdueDays("2026-12-20", now)).toBe(0);
  });
  it("tanggal tidak valid = 0", () => {
    expect(overdueDays("bukan tanggal")).toBe(0);
    expect(overdueDays(null)).toBe(0);
  });
});

describe("paket pertemuan", () => {
  it("menghitung sisa kuota", () => {
    expect(packageUsage(8, 3)).toEqual({ quota: 8, used: 3, remaining: 5 });
    expect(packageUsage(8, 10)).toEqual({ quota: 8, used: 10, remaining: 0 });
  });
  it("kuota kosong berarti bukan paket", () => {
    expect(packageUsage(0, 3)).toBeNull();
    expect(packageUsage(null, 0)).toBeNull();
  });
  it("normalisasi jumlah pertemuan dibatasi 1–60", () => {
    expect(normalizePackageSessions(8)).toBe(8);
    expect(normalizePackageSessions(0)).toBe(8);
    expect(normalizePackageSessions(999)).toBe(60);
    expect(normalizePackageSessions("4")).toBe(4);
  });
});

describe("mode bayar", () => {
  it("default les dulu baru bayar", () => {
    expect(normalizeBillingTiming(null)).toBe("ARREAR");
    expect(normalizeBillingTiming("PREPAID")).toBe("PREPAID");
    expect(normalizeBillingTiming("aneh")).toBe("ARREAR");
  });
  it("label siap tampil", () => {
    expect(billingTimingLabel("PREPAID")).toBe("Bayar di awal (paket)");
    expect(billingTimingLabel("ARREAR")).toBe("Bayar di akhir");
  });
});

describe("generateReceiptNo", () => {
  it("berformat KW-YYYYMMDD-XXXX dan memakai alfabet aman", () => {
    const now = new Date(2026, 11, 6);
    const no = generateReceiptNo(now, () => 0.5);
    expect(no).toMatch(/^KW-20261206-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
  });
  it("selalu 4 karakter walau random mendekati 1", () => {
    const no = generateReceiptNo(new Date(2026, 0, 2), () => 0.999999);
    expect(no.slice(-4)).toHaveLength(4);
    expect(no.startsWith("KW-20260102-")).toBe(true);
  });
});
