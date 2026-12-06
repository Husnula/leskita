import { describe, it, expect } from "vitest";
import {
  buildMonthlyDrafts,
  buildPackageDrafts,
  buildPerSessionDraftsBySubject,
  isPackageSubject,
  packageKey,
  type StudentRow,
} from "../src/lib/fees";
import type { SubjectFeeRow } from "../src/lib/students";

const student = (over: Partial<StudentRow> = {}): StudentRow => ({
  id: "s1",
  name: "Kevin",
  fee_amount: 0,
  fee_type: "MONTHLY",
  pricing_plan_id: null,
  discount_amount: 0,
  ...over,
});

const subject = (over: Partial<SubjectFeeRow> = {}): SubjectFeeRow => ({
  subject: "Matematika",
  pricing_plan_id: null,
  fee_type: "PER_SESSION",
  fee_amount: 50000,
  billing_timing: "PREPAID",
  package_sessions: 4,
  ...over,
});

describe("isPackageSubject", () => {
  it("mengenali mapel paket tanpa beda huruf besar", () => {
    expect(isPackageSubject([subject()], "matematika")).toBe(true);
    expect(isPackageSubject([subject({ billing_timing: "ARREAR" })], "Matematika")).toBe(false);
    expect(isPackageSubject([subject()], "Fisika")).toBe(false);
  });
});

describe("buildMonthlyDrafts dengan mapel paket", () => {
  it("mapel paket tidak masuk tagihan bulanan", () => {
    const enrollments = new Map<string, SubjectFeeRow[]>([["s1", [subject({ fee_type: "MONTHLY" })]]]);
    const { drafts, skipped } = buildMonthlyDrafts(
      [student()], [], new Map(), new Set(), { period: "2026-12" }, enrollments
    );
    expect(drafts).toHaveLength(0);
    expect(skipped.perSession[0]?.reason).toBe("paket pertemuan");
  });

  it("mapel bulanan biasa tetap ditagih", () => {
    const enrollments = new Map<string, SubjectFeeRow[]>([
      ["s1", [subject({ fee_type: "MONTHLY", billing_timing: "ARREAR", fee_amount: 300000 })]],
    ]);
    const { drafts } = buildMonthlyDrafts(
      [student()], [], new Map(), new Set(), { period: "2026-12" }, enrollments
    );
    expect(drafts[0]?.amount).toBe(300000);
  });
});

describe("buildPerSessionDraftsBySubject dengan mapel paket", () => {
  it("absensi mapel paket tidak ditagih per sesi", () => {
    const enrollments = new Map<string, SubjectFeeRow[]>([["s1", [subject()]]]);
    const { drafts } = buildPerSessionDraftsBySubject([student()], enrollments, [
      { id: "a1", student_id: "s1", subject: "Matematika", charge_amount: 50000 },
    ]);
    expect(drafts).toHaveLength(0);
  });
});

describe("buildPackageDrafts", () => {
  const enrollments = new Map<string, SubjectFeeRow[]>([["s1", [subject()]]]);

  it("menerbitkan paket pertama sebesar tarif × kuota", () => {
    const { drafts } = buildPackageDrafts([student()], enrollments, new Map(), new Map());
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ subject: "Matematika", quota: 4, unit_amount: 50000, amount: 200000 });
  });

  it("menahan paket baru selama kuota lama belum habis", () => {
    const pkg = { id: "f1", subject: "Matematika", quantity: 4, status: "PAID", created_at: "2026-12-01" };
    const packages = new Map([[packageKey("s1", "Matematika"), [pkg]]]);
    const { drafts, skipped } = buildPackageDrafts([student()], enrollments, packages, new Map([["f1", 1]]));
    expect(drafts).toHaveLength(0);
    expect(skipped[0]?.reason).toContain("tersisa 3");
  });

  it("menahan paket baru kalau paket lama belum lunas", () => {
    const pkg = { id: "f1", subject: "Matematika", quantity: 4, status: "UNPAID", created_at: "2026-12-01" };
    const packages = new Map([[packageKey("s1", "Matematika"), [pkg]]]);
    const { drafts, skipped } = buildPackageDrafts([student()], enrollments, packages, new Map([["f1", 4]]));
    expect(drafts).toHaveLength(0);
    expect(skipped[0]?.reason).toContain("belum lunas");
  });

  it("menerbitkan paket berikutnya setelah kuota habis & lunas", () => {
    const pkg = { id: "f1", subject: "Matematika", quantity: 4, status: "PAID", created_at: "2026-12-01" };
    const packages = new Map([[packageKey("s1", "Matematika"), [pkg]]]);
    const { drafts } = buildPackageDrafts([student()], enrollments, packages, new Map([["f1", 4]]));
    expect(drafts).toHaveLength(1);
  });

  it("paket ikut potongan siswa", () => {
    const { drafts } = buildPackageDrafts(
      [student({ discount_amount: 25000 })], enrollments, new Map(), new Map()
    );
    expect(drafts[0]?.amount).toBe(175000);
  });
});
