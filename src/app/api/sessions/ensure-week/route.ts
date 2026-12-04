import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";
import { buildWeekSessions, jakartaIso, jakartaToday, mondayOf, type ExistingSession, type ScheduleRuleSlot } from "@/lib/schedule";
import dayjs from "dayjs";

export const runtime = "edge";

// POST /api/sessions/ensure-week
// Membuat pertemuan dari jadwal tetap untuk pekan yang diminta. Idempoten:
// pertemuan yang sudah ada (rule + waktu sama) tidak dibuat ulang, dan pekan
// yang sudah lewat tidak pernah dibuat otomatis.
export async function POST(request: Request) {
  const db = getAdminClient();
  if (!db) return NextResponse.json({ success: false, message: "Koneksi server belum tersedia." }, { status: 500 });

  const auth = await requireTeacher(request, db);
  if ("error" in auth) return auth.error;
  if (auth.profile.role !== "TEACHER" || !auth.profile.tenant_id) {
    return NextResponse.json({ success: false, message: "Akses ditolak." }, { status: 403 });
  }
  const tenantId = auth.profile.tenant_id;

  const body = await request.json().catch(() => ({} as Record<string, unknown>));
  const requested = /^\d{4}-\d{2}-\d{2}$/.test(String(body.from ?? "")) ? String(body.from) : jakartaToday();
  const weeks = Math.max(1, Math.min(Number(body.weeks) || 1, 8));

  const todayMonday = mondayOf(jakartaToday());
  const requestedMonday = mondayOf(requested);
  // Jangan pernah membuat pertemuan untuk pekan yang sudah lewat.
  const start = requestedMonday.isBefore(todayMonday) ? todayMonday : requestedMonday;
  const startDate = start.format("YYYY-MM-DD");
  const endDate = start.add(weeks * 7, "day").format("YYYY-MM-DD");

  const { data: rules, error: ruleError } = await db
    .from("schedule_rules")
    .select("id, student_id, class_id, subject, day_of_week, start_time, duration_minutes, location")
    .eq("tenant_id", tenantId)
    .eq("active", true) as { data: ScheduleRuleSlot[] | null; error: { message: string; code?: string } | null };

  if (ruleError?.code === "42P01" || ruleError?.code === "PGRST205") {
    return NextResponse.json({ success: true, created: 0, ready: false, message: "Jadwal tetap belum tersedia." });
  }
  if (ruleError) return NextResponse.json({ success: false, message: ruleError.message }, { status: 500 });
  if (!rules?.length) return NextResponse.json({ success: true, created: 0, ready: true });

  const { data: existing, error: sessionError } = await db
    .from("sessions")
    .select("schedule_rule_id, start_at")
    .eq("tenant_id", tenantId)
    .gte("start_at", jakartaIso(startDate, "00:00"))
    .lt("start_at", jakartaIso(endDate, "00:00")) as { data: ExistingSession[] | null; error: { message: string; code?: string } | null };

  if (sessionError) return NextResponse.json({ success: false, message: sessionError.message }, { status: 500 });

  const payload = buildWeekSessions({
    tenantId,
    weekStart: dayjs(startDate),
    rules,
    existing: existing ?? [],
    weeks,
  });

  if (payload.length === 0) {
    return NextResponse.json({ success: true, created: 0, ready: true, weekStart: start.format("YYYY-MM-DD") });
  }

  const { error: insertError } = await db.from("sessions").insert(payload as never) as { error: { message: string; code?: string } | null };
  if (insertError) {
    // Kalau unique index sudah ada dan ada balapan dua tab, anggap sukses diam-diam.
    if (insertError.code === "23505") {
      return NextResponse.json({ success: true, created: 0, ready: true, weekStart: start.format("YYYY-MM-DD") });
    }
    return NextResponse.json({ success: false, message: insertError.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    created: payload.length,
    ready: true,
    weekStart: start.format("YYYY-MM-DD"),
  });
}
