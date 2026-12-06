import { describe, expect, it } from "vitest";
import {
  classLevelsFor,
  formatJenjang,
  generateAccessCode,
  isValidAccessCode,
  normalizeAccessCode,
  normalizeClassLevel,
  primarySubject,
  subjectUnitPrice,
  summarizeFeeLabel,
  summarizeStudentFees,
  validateStudentAcademic,
  validateStudentSubjects,
} from "../src/lib/students";

describe("kode akses portal", () => {
  it("membuat kode format LK-XXXXXX tanpa huruf ambigu", () => {
    const code = generateAccessCode();
    expect(code).toMatch(/^LK-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect(generateAccessCode()).not.toBe(code);
  });

  it("menormalkan ketikan orang tua", () => {
    expect(normalizeAccessCode("lk-8f3k2a")).toBe("LK-8F3K2A");
    expect(normalizeAccessCode(" LK8F3K2A ")).toBe("LK-8F3K2A");
    expect(normalizeAccessCode("8f3k2a")).toBe("LK-8F3K2A");
    expect(normalizeAccessCode("")).toBe("");
    expect(normalizeAccessCode(null)).toBe("");
  });

  it("menolak kode yang belum lengkap", () => {
    expect(isValidAccessCode("LK-8F3K2A")).toBe(true);
    expect(isValidAccessCode("8f3k2a")).toBe(true);
    expect(isValidAccessCode("LK-ABC")).toBe(false);
    expect(isValidAccessCode("")).toBe(false);
  });
});

describe("classLevelsFor", () => {
  it("hanya SD/SMP/SMA yang punya kelas", () => {
    expect(classLevelsFor("SD")).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(classLevelsFor("SMP")).toEqual(["7", "8", "9"]);
    expect(classLevelsFor("SMA")).toEqual(["10", "11", "12"]);
    expect(classLevelsFor("TK")).toEqual([]);
    expect(classLevelsFor("UMUM")).toEqual([]);
    expect(classLevelsFor(null)).toEqual([]);
  });
});

describe("normalizeClassLevel", () => {
  it("membuang kelas yang tidak cocok dengan jenjang", () => {
    expect(normalizeClassLevel("SD", "4")).toBe("4");
    expect(normalizeClassLevel("SD", "9")).toBeNull();
    expect(normalizeClassLevel("TK", "1")).toBeNull();
    expect(normalizeClassLevel("SD", "  ")).toBeNull();
  });
});

describe("formatJenjang", () => {
  it("menampilkan jenjang + kelas", () => {
    expect(formatJenjang("SD", "4")).toBe("SD Kelas 4");
    expect(formatJenjang("SMA", "11")).toBe("SMA Kelas 11");
  });

  it("TK & Umum tanpa kelas", () => {
    expect(formatJenjang("TK", null)).toBe("TK");
    expect(formatJenjang("UMUM", null)).toBe("Umum");
    expect(formatJenjang("TK", "1")).toBe("TK");
  });

  it("data lama tanpa jenjang tetap tampil apa adanya", () => {
    expect(formatJenjang(null, "SMA Kelas 10")).toBe("SMA Kelas 10");
    expect(formatJenjang(null, null)).toBe("-");
  });
});

describe("validateStudentAcademic", () => {
  it("menerima kombinasi yang valid", () => {
    expect(validateStudentAcademic({ education_level: "SD", grade: "3" })).toBeNull();
    expect(validateStudentAcademic({ education_level: "TK", grade: null })).toBeNull();
    expect(validateStudentAcademic({ education_level: "UMUM", grade: "" })).toBeNull();
  });

  it("menolak kombinasi yang tidak valid", () => {
    expect(validateStudentAcademic({ education_level: "SD", grade: "9" })).toMatch(/tidak tersedia/i);
    expect(validateStudentAcademic({ education_level: "SD", grade: "" })).toMatch(/wajib/i);
    expect(validateStudentAcademic({ education_level: "TK", grade: "1" })).toMatch(/tidak memakai kelas/i);
    expect(validateStudentAcademic({ education_level: "SMK", grade: "10" })).toMatch(/tidak valid/i);
  });

  it("mengizinkan data lama tanpa jenjang", () => {
    expect(validateStudentAcademic({ education_level: null, grade: "SMA Kelas 10" })).toBeNull();
  });
});

describe("validateStudentSubjects", () => {
  it("minimal satu mapel", () => {
    expect(validateStudentSubjects([])).toMatch(/minimal satu/i);
    expect(validateStudentSubjects([{ subject: "   " }])).toMatch(/minimal satu/i);
  });

  it("menolak mapel dobel tanpa peduli huruf besar/kecil", () => {
    expect(validateStudentSubjects([{ subject: "Matematika" }, { subject: " matematika " }])).toMatch(/lebih dari sekali/i);
  });

  it("menerima beberapa mapel berbeda", () => {
    expect(validateStudentSubjects([{ subject: "Matematika" }, { subject: "Fisika" }])).toBeNull();
  });

  it("menolak tarif negatif", () => {
    expect(validateStudentSubjects([{ subject: "Matematika", fee_amount: -1 }])).toMatch(/negatif/i);
  });
});

describe("primarySubject", () => {
  it("mengambil mapel pertama untuk kolom lama students.subject", () => {
    expect(primarySubject([{ subject: "  Matematika " }, { subject: "Fisika" }])).toBe("Matematika");
    expect(primarySubject([])).toBe("");
  });
});

describe("summarizeStudentFees", () => {
  it("menjumlahkan hanya mapel bulanan", () => {
    const result = summarizeStudentFees([
      { subject: "Matematika", fee_type: "MONTHLY", fee_amount: 300000, pricing_plan_id: "plan-a" },
      { subject: "Fisika", fee_type: "MONTHLY", fee_amount: 250000, pricing_plan_id: "plan-b" },
      { subject: "Kimia", fee_type: "PER_SESSION", fee_amount: 100000, pricing_plan_id: "plan-c" },
    ]);
    expect(result).toEqual({ fee_type: "MONTHLY", fee_amount: 550000, pricing_plan_id: "plan-a" });
  });

  it("per sesi saja memakai tarif mapel pertama", () => {
    expect(summarizeStudentFees([
      { subject: "Matematika", fee_type: "PER_SESSION", fee_amount: 90000 },
      { subject: "Fisika", fee_type: "PER_SESSION", fee_amount: 120000 },
    ])).toEqual({ fee_type: "PER_SESSION", fee_amount: 90000, pricing_plan_id: null });
  });
});

describe("summarizeFeeLabel", () => {
  it("memisahkan total bulanan dan jumlah mapel per sesi", () => {
    expect(summarizeFeeLabel([
      { subject: "Matematika", fee_type: "MONTHLY", fee_amount: 300000 },
      { subject: "Fisika", fee_type: "PER_SESSION", fee_amount: 90000 },
      { subject: "Kimia", fee_type: "PER_SESSION", fee_amount: 75000 },
    ])).toEqual({ monthlyTotal: 300000, perSessionCount: 2, perSessionMin: 75000 });
  });
});

describe("subjectUnitPrice", () => {
  const enrollments = [
    { subject: "Matematika", fee_type: "MONTHLY", fee_amount: 300000 },
    { subject: "Fisika", fee_type: "PER_SESSION", fee_amount: 90000 },
  ];

  it("memakai tarif mapel per sesi yang cocok", () => {
    expect(subjectUnitPrice(enrollments, "fisika")).toEqual({ isPerSession: true, unitAmount: 90000 });
  });

  it("mapel bulanan tidak dihitung per sesi", () => {
    expect(subjectUnitPrice(enrollments, "Matematika")).toEqual({ isPerSession: false, unitAmount: 0 });
  });

  it("mapel tak terdaftar memakai snapshot siswa", () => {
    expect(subjectUnitPrice([], "Kimia", { fee_type: "PER_SESSION", fee_amount: 75000 }))
      .toEqual({ isPerSession: true, unitAmount: 75000 });
    expect(subjectUnitPrice([], "Kimia", { fee_type: "MONTHLY", fee_amount: 300000 }))
      .toEqual({ isPerSession: false, unitAmount: 0 });
  });

  it("tarif 0 tidak menghasilkan tagihan", () => {
    expect(subjectUnitPrice([{ subject: "Fisika", fee_type: "PER_SESSION", fee_amount: 0 }], "Fisika"))
      .toEqual({ isPerSession: false, unitAmount: 0 });
  });
});
