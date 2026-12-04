import { describe, it, expect } from "vitest";
import { buildMonthlyDrafts, buildPerSessionDraftsBySubject, mergePerSessionIntoMonthly, splitShare, type PlanRow, type StudentRow } from "../src/lib/fees";

const plan = (over: Partial<PlanRow>): PlanRow => ({
  id: "p1",
  name: "Privat SMA",
  amount: 400000,
  billing_type: "MONTHLY",
  group_billing: "PER_STUDENT",
  applies_to: "ANY",
  ...over,
});

const student = (over: Partial<StudentRow>): StudentRow => ({
  id: "s1",
  name: "Siswa A",
  fee_amount: 0,
  fee_type: "MONTHLY",
  pricing_plan_id: null,
  ...over,
});

const usage = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe("splitShare", () => {
  it("membagi rata dan membulatkan ke atas", () => {
    expect(splitShare(600000, 3)).toBe(200000);
    expect(splitShare(5000, 3)).toBe(1667);
  });
  it("tidak membagi kalau hanya satu anak", () => {
    expect(splitShare(600000, 1)).toBe(600000);
    expect(splitShare(600000, 0)).toBe(600000);
  });
});

describe("buildMonthlyDrafts", () => {
  it("memakai nominal tarif untuk tarif per anak", () => {
    const { drafts } = buildMonthlyDrafts(
      [student({ pricing_plan_id: "p1", fee_amount: 999999 })],
      [plan({})],
      usage({ p1: 2 }),
      new Set()
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0].amount).toBe(400000);
    expect(drafts[0].description).toContain("Privat SMA");
  });

  it("membagi tarif patungan ke jumlah siswa aktif di tarif itu", () => {
    const { drafts } = buildMonthlyDrafts(
      [
        student({ id: "s1", pricing_plan_id: "p1" }),
        student({ id: "s2", name: "Siswa B", pricing_plan_id: "p1" }),
        student({ id: "s3", name: "Siswa C", pricing_plan_id: "p1" }),
      ],
      [plan({ amount: 600000, group_billing: "SPLIT_EQUAL" })],
      usage({ p1: 3 }),
      new Set()
    );
    expect(drafts.map((d) => d.amount)).toEqual([200000, 200000, 200000]);
    expect(drafts[0].description).toContain("patungan 3 anak");
  });

  it("tidak membagi kalau tarif khusus individu", () => {
    const { drafts } = buildMonthlyDrafts(
      [student({ pricing_plan_id: "p1" })],
      [plan({ amount: 600000, group_billing: "SPLIT_EQUAL", applies_to: "INDIVIDUAL" })],
      usage({ p1: 3 }),
      new Set()
    );
    expect(drafts[0].amount).toBe(600000);
  });

  it("memakai nominal siswa kalau tanpa tarif katalog", () => {
    const { drafts } = buildMonthlyDrafts(
      [student({ fee_amount: 275000 })],
      [],
      usage({}),
      new Set()
    );
    expect(drafts[0].amount).toBe(275000);
    expect(drafts[0].description).toBe("Les Bulanan");
  });

  it("melewati siswa bertarif per sesi", () => {
    const { drafts, skipped } = buildMonthlyDrafts(
      [student({ pricing_plan_id: "p1" })],
      [plan({ billing_type: "PER_SESSION", amount: 75000 })],
      usage({ p1: 1 }),
      new Set()
    );
    expect(drafts).toHaveLength(0);
    expect(skipped.perSession).toHaveLength(1);
  });

  it("melewati siswa yang tarifnya belum diisi", () => {
    const { drafts, skipped } = buildMonthlyDrafts(
      [student({ fee_amount: 0 })],
      [],
      usage({}),
      new Set()
    );
    expect(drafts).toHaveLength(0);
    expect(skipped.noFee).toHaveLength(1);
  });

  it("melewati siswa yang sudah punya tagihan periode ini", () => {
    const { drafts, skipped } = buildMonthlyDrafts(
      [student({ id: "s1", fee_amount: 300000 })],
      [],
      usage({}),
      new Set(["s1"])
    );
    expect(drafts).toHaveLength(0);
    expect(skipped.existing).toHaveLength(1);
  });

  it("mencampur beberapa tarif dalam satu periode", () => {
    const { drafts, skipped } = buildMonthlyDrafts(
      [
        student({ id: "s1", name: "A", pricing_plan_id: "p1" }),
        student({ id: "s2", name: "B", pricing_plan_id: "p1" }),
        student({ id: "s3", name: "C", pricing_plan_id: "p2" }),
        student({ id: "s4", name: "D", fee_amount: 0 }),
      ],
      [
        plan({ id: "p1", amount: 600000, group_billing: "SPLIT_EQUAL" }),
        plan({ id: "p2", name: "Per Sesi", amount: 75000, billing_type: "PER_SESSION" }),
      ],
      usage({ p1: 2, p2: 1 }),
      new Set()
    );
    expect(drafts).toHaveLength(2);
    expect(drafts.every((d) => d.amount === 300000)).toBe(true);
    expect(skipped.perSession).toHaveLength(1);
    expect(skipped.noFee).toHaveLength(1);
  });
});

describe("buildPerSessionDraftsBySubject", () => {
  const enrollments = new Map([
    ["s1", [
      { subject: "Matematika", fee_type: "MONTHLY", fee_amount: 300000 },
      { subject: "Fisika", fee_type: "PER_SESSION", fee_amount: 90000 },
    ]],
  ]);

  it("hanya menagih mapel per sesi dari absensi", () => {
    const { drafts } = buildPerSessionDraftsBySubject(
      [student({ id: "s1", fee_type: "MONTHLY", fee_amount: 300000 })],
      enrollments,
      [
        { id: "a1", student_id: "s1", subject: "Matematika" },
        { id: "a2", student_id: "s1", subject: "Fisika" },
        { id: "a3", student_id: "s1", subject: "Fisika" },
      ]
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0].quantity).toBe(2);
    expect(drafts[0].gross).toBe(180000);
    expect(drafts[0].attendance_ids).toEqual(["a2", "a3"]);
    expect(drafts[0].description).toContain("Fisika 2×");
  });

  it("mapel tak terdaftar memakai snapshot siswa", () => {
    const { drafts } = buildPerSessionDraftsBySubject(
      [student({ id: "s1", fee_type: "PER_SESSION", fee_amount: 75000 })],
      new Map(),
      [{ id: "a1", student_id: "s1", subject: "Kimia" }]
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0].amount).toBe(75000);
  });

  it("mapel bulanan saja tidak menghasilkan tagihan per sesi", () => {
    const { drafts } = buildPerSessionDraftsBySubject(
      [student({ id: "s1", fee_type: "MONTHLY", fee_amount: 300000 })],
      enrollments,
      [{ id: "a1", student_id: "s1", subject: "Matematika" }]
    );
    expect(drafts).toHaveLength(0);
  });
});

describe("mergePerSessionIntoMonthly", () => {
  it("menggabungkan sesi ke tagihan bulanan jadi satu invoice", () => {
    const monthly = [{ student_id: "s1", student_name: "A", amount: 300000, description: "Les Bulanan" }];
    const remaining = mergePerSessionIntoMonthly(monthly, [
      {
        student_id: "s1",
        student_name: "A",
        amount: 180000,
        gross: 180000,
        description: "Les per sesi",
        quantity: 2,
        unit_amount: 90000,
        attendance_ids: ["a2", "a3"],
      },
    ]);
    expect(monthly[0].amount).toBe(480000);
    expect(monthly[0].description).toContain("2 sesi");
    expect(remaining).toHaveLength(0);
  });

  it("siswa tanpa tagihan bulanan tetap dapat tagihan sesi sendiri", () => {
    const remaining = mergePerSessionIntoMonthly([], [
      { student_id: "s2", student_name: "B", amount: 90000, description: "Les per sesi", quantity: 1, unit_amount: 90000 },
    ]);
    expect(remaining).toHaveLength(1);
  });
});

describe("buildMonthlyDrafts dengan pendaftaran mapel", () => {
  it("menjumlahkan semua mapel bulanan, bukan tertimpa tarif pertama", () => {
    const enrollments = new Map([
      ["s1", [
        { subject: "Matematika", pricing_plan_id: "p1", fee_type: "MONTHLY", fee_amount: 300000 },
        { subject: "Fisika", pricing_plan_id: null, fee_type: "MONTHLY", fee_amount: 250000 },
      ]],
    ]);
    const { drafts } = buildMonthlyDrafts(
      [student({ pricing_plan_id: "p1", fee_amount: 550000 })],
      [plan({ amount: 300000 })],
      usage({ p1: 1 }),
      new Set(),
      { period: "" },
      enrollments
    );
    expect(drafts[0].amount).toBe(550000);
    expect(drafts[0].description).toContain("Matematika");
    expect(drafts[0].description).toContain("Fisika");
  });

  it("mapel per sesi tidak masuk tagihan bulanan", () => {
    const enrollments = new Map([
      ["s1", [
        { subject: "Matematika", pricing_plan_id: null, fee_type: "MONTHLY", fee_amount: 300000 },
        { subject: "Fisika", pricing_plan_id: null, fee_type: "PER_SESSION", fee_amount: 90000 },
      ]],
    ]);
    const { drafts } = buildMonthlyDrafts(
      [student({ fee_amount: 300000 })],
      [],
      usage({}),
      new Set(),
      { period: "" },
      enrollments
    );
    expect(drafts[0].amount).toBe(300000);
  });

  it("siswa hanya mapel per sesi tetap dilewati tagihan bulanan", () => {
    const enrollments = new Map([
      ["s1", [{ subject: "Fisika", pricing_plan_id: null, fee_type: "PER_SESSION", fee_amount: 90000 }]],
    ]);
    const { drafts, skipped } = buildMonthlyDrafts(
      [student({ fee_type: "MONTHLY", fee_amount: 0 })],
      [],
      usage({}),
      new Set(),
      { period: "" },
      enrollments
    );
    expect(drafts).toHaveLength(0);
    expect(skipped.perSession).toHaveLength(1);
  });
});

describe("tagihan kelas grup", () => {
  const groupFee = [{ class_id: "c1", class_name: "Kelas Fokus TKA", subject: "Fokus TKA", fee_type: "MONTHLY", fee_amount: 400000 }];

  it("menambahkan tarif kelas bulanan ke tagihan privat bulanan", () => {
    const enrollments = new Map([
      ["s1", [{ subject: "Biologi", fee_type: "MONTHLY", fee_amount: 300000 }]],
    ]);
    const { drafts } = buildMonthlyDrafts(
      [student({})], [], usage({}), new Set(), { period: "" },
      enrollments,
      new Map([["s1", groupFee]])
    );
    expect(drafts[0].amount).toBe(700000);
    expect(drafts[0].description).toContain("Biologi");
    expect(drafts[0].description).toContain("Kelas Fokus TKA");
  });

  it("siswa yang hanya ikut kelas grup tetap ditagih", () => {
    const { drafts } = buildMonthlyDrafts(
      [student({ fee_amount: 0 })], [], usage({}), new Set(), { period: "" },
      new Map(),
      new Map([["s1", groupFee]])
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0].amount).toBe(400000);
  });

  it("kelas grup per sesi tidak masuk tagihan bulanan", () => {
    const { drafts, skipped } = buildMonthlyDrafts(
      [student({})], [], usage({}), new Set(), { period: "" },
      new Map(),
      new Map([["s1", [{ ...groupFee[0], fee_type: "PER_SESSION", fee_amount: 50000 }]]])
    );
    expect(drafts).toHaveLength(0);
    expect(skipped.perSession).toHaveLength(1);
  });
});

describe("tarif per sesi dari absensi", () => {
  it("memakai nominal yang tertulis di baris absensi (tarif kelas grup)", () => {
    const { drafts } = buildPerSessionDraftsBySubject(
      [student({ id: "s1", name: "Tono" })],
      new Map(),
      [
        { id: "a1", student_id: "s1", subject: "Fokus TKA", charge_amount: 50000 },
        { id: "a2", student_id: "s1", subject: "Fokus TKA", charge_amount: 50000 },
      ]
    );
    expect(drafts[0].quantity).toBe(2);
    expect(drafts[0].gross).toBe(100000);
    expect(drafts[0].attendance_ids).toEqual(["a1", "a2"]);
  });

  it("jatuh ke tarif mapel bila baris absensi lama belum punya nominal", () => {
    const enrollments = new Map([
      ["s1", [{ subject: "Fisika", fee_type: "PER_SESSION", fee_amount: 90000 }]],
    ]);
    const { drafts } = buildPerSessionDraftsBySubject(
      [student({ id: "s1", name: "Tono", fee_type: "MONTHLY", fee_amount: 0 })],
      enrollments,
      [{ id: "a1", student_id: "s1", subject: "Fisika", charge_amount: 0 }]
    );
    expect(drafts[0].gross).toBe(90000);
  });

  it("baris absensi bertarif 0 tidak ditagih", () => {
    const { drafts } = buildPerSessionDraftsBySubject(
      [student({ id: "s1" })],
      new Map(),
      [{ id: "a1", student_id: "s1", subject: "Fokus TKA", charge_amount: 0 }]
    );
    expect(drafts).toHaveLength(0);
  });
});
