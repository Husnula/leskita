// Logika jadwal: satu pola mingguan (schedule_rules) → banyak pertemuan nyata
// (sessions). Semua perhitungan waktu memakai WIB eksplisit supaya hasilnya sama
// di browser guru maupun di server (edge runtime bisa UTC).

import dayjs from "dayjs";

export const JAKARTA_OFFSET = "+07:00";

export type ScheduleRuleSlot = {
  id: string;
  student_id: string | null;
  class_id: string | null;
  subject: string;
  day_of_week: number; // 0 = Minggu, 1 = Senin, ...
  start_time: string; // "HH:mm"
  duration_minutes: number;
  location: string | null;
};

export type ExistingSession = { schedule_rule_id: string | null; start_at: string };

export type SessionInsert = {
  tenant_id: string;
  schedule_rule_id: string;
  student_id: string | null;
  class_id: string | null;
  subject: string;
  start_at: string;
  duration_minutes: number;
  location: string | null;
  status: string;
};

/** Senin 00:00 dari tanggal mana pun. */
export function mondayOf(date: dayjs.ConfigType) {
  const d = dayjs(date);
  return d.subtract((d.day() + 6) % 7, "day").startOf("day");
}

/** Tanggal "YYYY-MM-DD" pada zona Asia/Jakarta, bukan zona mesin. */
export function jakartaToday(now: Date = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

/** Jam dinding WIB → ISO UTC. */
export function jakartaIso(date: string, time: string) {
  const safe = /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : "00:00";
  return new Date(`${date}T${safe}:00${JAKARTA_OFFSET}`).toISOString();
}

/**
 * Bangun daftar sesi yang belum ada untuk `weeks` pekan mulai `weekStart`.
 * Idempoten: sesi yang sudah punya (schedule_rule_id + waktu) yang sama dilewati,
 * jadi aman dipanggil setiap halaman jadwal dibuka.
 */
export function buildWeekSessions(input: {
  tenantId: string;
  weekStart: dayjs.ConfigType;
  rules: ScheduleRuleSlot[];
  existing: ExistingSession[];
  weeks?: number;
}): SessionInsert[] {
  const weeks = Math.max(1, Math.min(Math.floor(input.weeks ?? 1), 8));
  const start = mondayOf(input.weekStart);
  const existingKeys = new Set<string>();
  for (const row of input.existing) {
    if (!row.schedule_rule_id) continue;
    existingKeys.add(`${row.schedule_rule_id}|${dayjs(row.start_at).valueOf()}`);
  }

  const created: SessionInsert[] = [];
  for (let week = 0; week < weeks; week++) {
    for (let day = 0; day < 7; day++) {
      const date = start.add(week * 7 + day, "day");
      const dow = date.day();
      const dateKey = date.format("YYYY-MM-DD");
      for (const rule of input.rules) {
        if (rule.day_of_week !== dow) continue;
        const iso = jakartaIso(dateKey, rule.start_time);
        const key = `${rule.id}|${dayjs(iso).valueOf()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        created.push({
          tenant_id: input.tenantId,
          schedule_rule_id: rule.id,
          student_id: rule.student_id,
          class_id: rule.class_id,
          subject: rule.subject,
          start_at: iso,
          duration_minutes: Number(rule.duration_minutes) || 60,
          location: rule.location,
          status: "SCHEDULED",
        });
      }
    }
  }
  return created;
}

export type WeekEntity = {
  key: string;
  kind: "student" | "class";
  id: string;
  name: string;
};

export type WeakSession = {
  id: string;
  start_at: string;
  student_id: string | null;
  class_id: string | null;
  subject: string;
  status: string;
  students?: { name: string } | null;
  classes?: { name: string } | null;
};

/** Baris tabel "Pekan Ini": siswa & kelas yang punya sesi, urut nama. */
export function groupWeekEntities(sessions: WeakSession[]): WeekEntity[] {
  const map = new Map<string, WeekEntity>();
  for (const s of sessions) {
    if (s.class_id) {
      const key = `c:${s.class_id}`;
      if (!map.has(key)) map.set(key, { key, kind: "class", id: s.class_id, name: s.classes?.name ?? "Kelas" });
    } else if (s.student_id) {
      const key = `s:${s.student_id}`;
      if (!map.has(key)) map.set(key, { key, kind: "student", id: s.student_id, name: s.students?.name ?? "Siswa" });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "id"));
}

/** Sesi dalam satu hari untuk satu baris (siswa/kelas), urut jam. */
export function sessionsOfEntity(sessions: WeakSession[], entity: WeekEntity, date: dayjs.ConfigType) {
  const target = dayjs(date).format("YYYY-MM-DD");
  return sessions
    .filter((s) => dayjs(s.start_at).format("YYYY-MM-DD") === target)
    .filter((s) => (entity.kind === "class" ? s.class_id === entity.id : !s.class_id && s.student_id === entity.id))
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
}

/** Label status sesi dengan bahasa guru. */
export function sessionStatusLabel(status: string) {
  if (status === "DONE") return "Selesai";
  if (status === "CANCELLED") return "Batal";
  return "Akan datang";
}

/** Kunci unik untuk pratinjau lokal (dipakai test). */
export function sessionPreviewKey(ruleId: string, iso: string) {
  return `${ruleId}|${iso}`;
}
