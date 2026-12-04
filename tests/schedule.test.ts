import { describe, it, expect } from "vitest";
import dayjs from "dayjs";
import {
  buildWeekSessions,
  groupWeekEntities,
  jakartaIso,
  mondayOf,
  sessionsOfEntity,
  type ScheduleRuleSlot,
} from "../src/lib/schedule";

const rule = (over: Partial<ScheduleRuleSlot>): ScheduleRuleSlot => ({
  id: "r1",
  student_id: "s1",
  class_id: null,
  subject: "Biologi",
  day_of_week: 1, // Senin
  start_time: "19:00",
  duration_minutes: 90,
  location: null,
  ...over,
});

describe("waktu jadwal", () => {
  it("mondayOf selalu kembali ke Senin", () => {
    expect(mondayOf("2026-12-09").format("YYYY-MM-DD")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07").format("YYYY-MM-DD")).toBe("2026-12-07");
    expect(mondayOf("2026-12-13").format("YYYY-MM-DD")).toBe("2026-12-07");
  });

  it("jam dinding WIB dikonversi ke UTC tanpa ikut zona mesin", () => {
    expect(jakartaIso("2026-12-07", "19:00")).toBe("2026-12-07T12:00:00.000Z");
    expect(jakartaIso("2026-12-07", "19:00:00")).toBe("2026-12-07T12:00:00.000Z");
  });
});

describe("buildWeekSessions", () => {
  const base = {
    tenantId: "t1",
    weekStart: dayjs("2026-12-07"),
    rules: [rule({})],
    existing: [],
  };

  it("membuat satu sesi pada hari yang benar", () => {
    const payload = buildWeekSessions(base);
    expect(payload).toHaveLength(1);
    expect(payload[0].start_at).toBe("2026-12-07T12:00:00.000Z");
    expect(payload[0].status).toBe("SCHEDULED");
  });

  it("tidak membuat sesi yang sudah ada (idempoten)", () => {
    const existing = [{ schedule_rule_id: "r1", start_at: "2026-12-07T12:00:00.000Z" }];
    expect(buildWeekSessions({ ...base, existing })).toHaveLength(0);
  });

  it("menghasilkan beberapa pekan sekaligus", () => {
    const payload = buildWeekSessions({ ...base, weeks: 4 });
    expect(payload).toHaveLength(4);
    expect(payload.map((p) => p.start_at.slice(5, 10))).toEqual(["12-07", "12-14", "12-21", "12-28"]);
  });

  it("mengabaikan rule nonaktif yang tidak dikirim", () => {
    expect(buildWeekSessions({ ...base, rules: [] })).toHaveLength(0);
  });
});

describe("tabel pekan", () => {
  const sessions = [
    { id: "1", start_at: "2026-12-07T12:00:00.000Z", student_id: "s1", class_id: null, subject: "Biologi", status: "SCHEDULED", students: { name: "Tono" }, classes: null },
    { id: "2", start_at: "2026-12-08T12:00:00.000Z", student_id: null, class_id: "c1", subject: "Fokus TKA", status: "SCHEDULED", students: null, classes: { name: "Kelas Fokus TKA" } },
    { id: "3", start_at: "2026-12-12T12:00:00.000Z", student_id: null, class_id: "c1", subject: "Fokus TKA", status: "DONE", students: null, classes: { name: "Kelas Fokus TKA" } },
  ];

  it("membuat satu baris per siswa/kelas", () => {
    const entities = groupWeekEntities(sessions);
    expect(entities.map((e) => e.name).sort()).toEqual(["Kelas Fokus TKA", "Tono"]);
  });

  it("mengelompokkan sesi per tanggal", () => {
    const entities = groupWeekEntities(sessions);
    const tono = entities.find((e) => e.id === "s1")!;
    const kelas = entities.find((e) => e.id === "c1")!;
    expect(sessionsOfEntity(sessions, tono, "2026-12-07")).toHaveLength(1);
    expect(sessionsOfEntity(sessions, tono, "2026-12-08")).toHaveLength(0);
    expect(sessionsOfEntity(sessions, kelas, "2026-12-08")).toHaveLength(1);
    expect(sessionsOfEntity(sessions, kelas, "2026-12-12")).toHaveLength(1);
  });
});
