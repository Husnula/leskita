// Jenjang & kelas siswa. Satu sumber aturan untuk form, API, dan tampilan,
// supaya kombinasi "SD kelas 9" atau "TK kelas 1" tidak bisa tersimpan.

export const LEVELS = ["TK", "SD", "SMP", "SMA", "UMUM"] as const;
export type Level = (typeof LEVELS)[number];

export const CLASS_LEVELS: Record<Level, string[]> = {
  TK: [],
  SD: ["1", "2", "3", "4", "5", "6"],
  SMP: ["7", "8", "9"],
  SMA: ["10", "11", "12"],
  UMUM: [],
};

export const LEVEL_LABEL: Record<Level, string> = {
  TK: "TK",
  SD: "SD",
  SMP: "SMP",
  SMA: "SMA",
  UMUM: "Umum",
};

export function isLevel(value: unknown): value is Level {
  return typeof value === "string" && (LEVELS as readonly string[]).includes(value);
}

export function classLevelsFor(level?: string | null): string[] {
  return isLevel(level) ? CLASS_LEVELS[level] : [];
}

export function levelHasClasses(level?: string | null) {
  return classLevelsFor(level).length > 0;
}

/** Kelas valid untuk jenjang, atau null bila jenjang tidak memakai kelas / kelas tidak cocok. */
export function normalizeClassLevel(level: string | null | undefined, grade: string | null | undefined): string | null {
  if (!isLevel(level)) return grade?.trim() || null;
  const classes = CLASS_LEVELS[level];
  if (!classes.length) return null;
  const value = (grade ?? "").trim();
  return classes.includes(value) ? value : null;
}

/** Label siap tampil. Data lama tanpa jenjang tetap menampilkan teks aslinya. */
export function formatJenjang(level?: string | null, grade?: string | null) {
  if (!isLevel(level)) return (grade ?? "").trim() || "-";
  if (isLevel(level) && CLASS_LEVELS[level].length === 0) return LEVEL_LABEL[level];
  const normalized = normalizeClassLevel(level, grade);
  return normalized ? `${LEVEL_LABEL[level]} Kelas ${normalized}` : LEVEL_LABEL[level];
}

export type StudentAcademicInput = {
  education_level?: string | null;
  grade?: string | null;
};

/** Pesan error pertama untuk jenjang/kelas, atau null bila valid. */
export function validateStudentAcademic(input: StudentAcademicInput): string | null {
  const level = input.education_level ?? null;
  const grade = (input.grade ?? "").trim();

  if (level !== null && level !== "" && !isLevel(level)) return "Jenjang tidak valid.";
  if (!isLevel(level)) {
    // Data lama boleh tanpa jenjang; kelas bebas supaya edit tidak terblokir.
    return null;
  }
  if (CLASS_LEVELS[level].length === 0) {
    if (grade && grade !== "-") return `Jenjang ${LEVEL_LABEL[level]} tidak memakai kelas.`;
    return null;
  }
  if (!grade) return `Kelas wajib dipilih untuk jenjang ${LEVEL_LABEL[level]}.`;
  if (!CLASS_LEVELS[level].includes(grade)) {
    return `Kelas ${grade} tidak tersedia untuk jenjang ${LEVEL_LABEL[level]}.`;
  }
  return null;
}

export const SUBJECT_FEE_TYPES = ["MONTHLY", "PER_SESSION"] as const;
export type SubjectFeeType = (typeof SUBJECT_FEE_TYPES)[number];

export type StudentSubjectInput = {
  subject?: string;
  pricing_plan_id?: string | null;
  fee_type?: string | null;
  fee_amount?: number | null;
  billing_timing?: string | null;
  package_sessions?: number | null;
};

const normalizedSubject = (value: string) => value.trim().replace(/\s+/g, " ");

/** Bersihkan & validasi daftar mapel: minimal satu, tanpa duplikat (case-insensitive). */
export function validateStudentSubjects(subjects: StudentSubjectInput[] | undefined | null): string | null {
  const rows = (subjects ?? [])
    .map((row) => ({ ...row, subject: normalizedSubject(String(row.subject ?? "")) }))
    .filter((row) => row.subject.length > 0);

  if (rows.length === 0) return "Minimal satu mata pelajaran wajib diisi.";
  const seen = new Set<string>();
  for (const row of rows) {
    const key = row.subject.toLowerCase();
    if (seen.has(key)) return `Mapel "${row.subject}" ditulis lebih dari sekali.`;
    seen.add(key);
    if (Number(row.fee_amount) < 0) return `Tarif mapel "${row.subject}" tidak boleh negatif.`;
    if (row.billing_timing === "PREPAID") {
      const quota = Math.round(Number(row.package_sessions));
      if (!Number.isFinite(quota) || quota < 1 || quota > 60) {
        return `Jumlah pertemuan paket "${row.subject}" harus 1–60.`;
      }
    }
  }
  return null;
}

/** Mapel yang disimpan ke students.subject (kolom lama) = mapel pertama. */
export function primarySubject(subjects: StudentSubjectInput[] | undefined | null) {
  const rows = (subjects ?? []).filter((row) => normalizedSubject(String(row.subject ?? "")).length > 0);
  return rows.length ? normalizedSubject(String(rows[0].subject)) : "";
}

/**
 * Snapshot siswa untuk kolom lama students.fee_type / fee_amount / pricing_plan_id.
 * Rilis ini: nominal bulanan = total mapel bulanan. Mapel per sesi ditagih dari
 * absensi (tarif per mapel baru diselesaikan di Fase F), jadi tidak dijumlahkan
 * ke nominal bulanan agar tidak tertagih dua kali.
 */
export function summarizeStudentFees(subjects: StudentSubjectInput[] | undefined | null) {
  const rows = (subjects ?? []).filter((row) => normalizedSubject(String(row.subject ?? "")).length > 0);
  const monthly = rows.filter((row) => row.fee_type !== "PER_SESSION");
  const perSession = rows.filter((row) => row.fee_type === "PER_SESSION");

  if (monthly.length > 0) {
    return {
      fee_type: "MONTHLY" as const,
      fee_amount: monthly.reduce((total, row) => total + Math.max(Number(row.fee_amount) || 0, 0), 0),
      pricing_plan_id: monthly[0]?.pricing_plan_id ?? null,
    };
  }
  const first = perSession[0];
  return {
    fee_type: "PER_SESSION" as const,
    fee_amount: Math.max(Number(first?.fee_amount) || 0, 0),
    pricing_plan_id: first?.pricing_plan_id ?? null,
  };
}

// ---------------------------------------------------------------------------
// Kode akses Portal Orang Tua (pengganti login email).
// Satu siswa = satu kode pendek yang dibagikan guru lewat WhatsApp.
// Tanpa 0/O dan 1/I supaya tidak tertukar saat dibaca dari pesan.
// ---------------------------------------------------------------------------
export const ACCESS_CODE_PREFIX = "LK-";
export const ACCESS_CODE_LENGTH = 6;
const ACCESS_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Kode baru, mis. "LK-8F3K2A". */
export function generateAccessCode() {
  const bytes = new Uint8Array(ACCESS_CODE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let code = ACCESS_CODE_PREFIX;
  for (const byte of bytes) code += ACCESS_CODE_ALPHABET[byte % ACCESS_CODE_ALPHABET.length];
  return code;
}

/** "lk-8f3k2a", "LK8F3K2A", atau "8f3k2a" → "LK-8F3K2A". */
export function normalizeAccessCode(input: unknown) {
  const raw = String(input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = raw.startsWith("LK") ? raw.slice(2) : raw;
  return body ? ACCESS_CODE_PREFIX + body : "";
}

export function isValidAccessCode(input: unknown) {
  return /^LK-[A-Z0-9]{6}$/.test(normalizeAccessCode(input));
}

export type SubjectFeeRow = {
  subject?: string | null;
  pricing_plan_id?: string | null;
  fee_type?: string | null;
  fee_amount?: number | null;
  billing_timing?: string | null;
  package_sessions?: number | null;
};

/**
 * Tarif satu pertemuan untuk mapel tertentu (Fase F).
 * Mapel bulanan menghasilkan 0 — hanya mapel PER_SESSION yang ditagih dari absensi.
 * Bila mapel tidak terdaftar (data lama), pakai snapshot siswa sebagai cadangan.
 */
export function subjectUnitPrice(
  enrollments: SubjectFeeRow[] | undefined | null,
  subject: string | null | undefined,
  fallback?: { fee_type?: string | null; fee_amount?: number | null }
): { isPerSession: boolean; unitAmount: number } {
  const key = normalizedSubject(String(subject ?? "")).toLowerCase();
  const row = (enrollments ?? []).find(
    (item) => normalizedSubject(String(item.subject ?? "")).toLowerCase() === key
  );
  const feeType = row ? row.fee_type : fallback?.fee_type;
  const amount = Number(row ? row.fee_amount : fallback?.fee_amount) || 0;
  if (feeType !== "PER_SESSION") return { isPerSession: false, unitAmount: 0 };
  const unitAmount = Math.max(Math.round(amount), 0);
  return { isPerSession: unitAmount > 0, unitAmount };
}

export type ClassFeeRow = {
  fee_type?: string | null;
  fee_amount?: number | null;
};

/**
 * Tarif satu pertemuan untuk peserta kelas (Fase F).
 * Sumbernya class_members.fee_amount, bukan snapshot siswa — Tono bisa ikut
 * kelas TKA Rp 400.000/bulan tanpa punya mapel privat itu.
 */
export function classUnitPrice(member: ClassFeeRow | undefined | null) {
  if (!member || member.fee_type !== "PER_SESSION") return { isPerSession: false, unitAmount: 0 };
  const unitAmount = Math.max(Math.round(Number(member.fee_amount) || 0), 0);
  return { isPerSession: unitAmount > 0, unitAmount };
}

/** Label ringkas tarif untuk tabel siswa. */
export function summarizeFeeLabel(subjects: StudentSubjectInput[] | undefined | null) {
  const rows = (subjects ?? []).filter((row) => normalizedSubject(String(row.subject ?? "")).length > 0);
  const monthlyTotal = rows
    .filter((row) => row.fee_type !== "PER_SESSION")
    .reduce((total, row) => total + Math.max(Number(row.fee_amount) || 0, 0), 0);
  const perSession = rows.filter((row) => row.fee_type === "PER_SESSION");
  const perSessionMin = perSession.length
    ? Math.min(...perSession.map((row) => Math.max(Number(row.fee_amount) || 0, 0)))
    : 0;
  return { monthlyTotal, perSessionCount: perSession.length, perSessionMin };
}
