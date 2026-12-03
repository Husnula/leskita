import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";
import { getSubscriptionInfo } from "@/lib/subscription";
import { generateInvoiceNo } from "@/lib/format";
import { buildMonthlyDrafts, buildPerSessionDrafts, type PlanRow, type StudentRow } from "@/lib/fees";

export const runtime = "edge";

type TenantRow = {
  status: string;
  trial_end: string | null;
  subscription_end: string | null;
  extra_students: number | null;
  plan: { name: string; student_limit: number } | null;
};

type AttendanceRow = { id: string; student_id: string };

function monthBounds(period: string) {
  const [y, m] = period.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return {
    startIso: new Date(`${period}-01T00:00:00+07:00`).toISOString(),
    endIso: new Date(`${next}-01T00:00:00+07:00`).toISOString(),
  };
}

// POST /api/fees/generate — tagihan bulanan dari tarif + tagihan per sesi dari absensi.
export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLE_KEY belum diset di environment server." }, { status: 500 });
  }

  const auth = await requireTeacher(request, supabaseAdmin);
  if ("error" in auth) return auth.error;
  const { profile } = auth;

  if (!profile.tenant_id) {
    return NextResponse.json({ success: false, message: "Akun ini tidak terhubung ke workspace." }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => ({} as Record<string, unknown>));
    const period = /^\d{4}-\d{2}$/.test(String(body.period ?? ""))
      ? String(body.period)
      : new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }).slice(0, 7);

    const { data: tenant } = await supabaseAdmin
      .from("tenants")
      .select("status, trial_end, subscription_end, extra_students, plan:plan_id(name, student_limit)")
      .eq("id", profile.tenant_id)
      .maybeSingle() as { data: TenantRow | null };

    if (!tenant) {
      return NextResponse.json({ success: false, message: "Workspace tidak ditemukan." }, { status: 404 });
    }

    const sub = getSubscriptionInfo(tenant);
    if (sub.isExpired) {
      return NextResponse.json(
        { success: false, message: "Masa aktif sudah berakhir. Akun dalam mode baca saja — tagihan tidak bisa dibuat." },
        { status: 403 }
      );
    }

    const { data: students } = await supabaseAdmin
      .from("students")
      .select("*")
      .eq("tenant_id", profile.tenant_id)
      .eq("status", "ACTIVE") as { data: StudentRow[] | null };

    const activeStudents = students ?? [];
    if (activeStudents.length === 0) {
      return NextResponse.json({
        success: true, created: 0, total: 0,
        skipped: { perSession: [], noFee: [], existing: [] },
        perSession: { ready: true, students: 0, units: 0, skipped: [] },
        message: "Tidak ada siswa aktif.",
      });
    }

    const planIds = Array.from(new Set(activeStudents.map((s) => s.pricing_plan_id).filter((x): x is string => Boolean(x))));
    let plans: PlanRow[] = [];
    if (planIds.length > 0) {
      const { data: planRows } = await supabaseAdmin
        .from("pricing_plans")
        .select("id, name, amount, billing_type, group_billing, applies_to")
        .eq("tenant_id", profile.tenant_id)
        .in("id", planIds) as { data: PlanRow[] | null };
      plans = planRows ?? [];
    }

    // Jumlah siswa aktif per tarif, untuk pembagian patungan.
    const planUsage = new Map<string, number>();
    for (const s of activeStudents) {
      if (!s.pricing_plan_id) continue;
      planUsage.set(s.pricing_plan_id, (planUsage.get(s.pricing_plan_id) ?? 0) + 1);
    }

    const { data: settings } = await supabaseAdmin
      .from("teacher_settings")
      .select("*")
      .eq("tenant_id", profile.tenant_id)
      .maybeSingle() as { data: { default_due_day: number | null; prorate_first_month: boolean | null } | null };

    const { data: existingFees } = await supabaseAdmin
      .from("fees")
      .select("student_id")
      .eq("tenant_id", profile.tenant_id)
      .eq("period", period) as { data: { student_id: string }[] | null };
    const existingIds = new Set((existingFees ?? []).map((f) => f.student_id));

    const monthly = buildMonthlyDrafts(activeStudents, plans, planUsage, existingIds, {
      period,
      prorate: Boolean(settings?.prorate_first_month),
    });

    // --- Tagihan per sesi: hanya absensi yang belum pernah ditagih ---
    let perSessionReady = true;
    const perSessionSkipped: { student: string; reason: string }[] = [];
    let perSessionCreated = 0;
    let perSessionUnits = 0;
    let perSessionStudents = 0;
    const attendanceIdsByStudent = new Map<string, string[]>();

    const { startIso, endIso } = monthBounds(period);
    const { data: attendanceRows, error: attendanceError } = await supabaseAdmin
      .from("attendance")
      .select("id, student_id, sessions!inner(start_at)")
      .eq("tenant_id", profile.tenant_id)
      .eq("billable", true)
      .is("fee_id", null)
      .gte("sessions.start_at", startIso)
      .lt("sessions.start_at", endIso) as { data: AttendanceRow[] | null; error: { message: string } | null };

    let perSessionDrafts: ReturnType<typeof buildPerSessionDrafts>["drafts"] = [];

    if (attendanceError) {
      // Sebelum migrasi 011, kolom attendance.fee_id belum ada.
      if (attendanceError.message.includes("fee_id")) {
        perSessionReady = false;
        perSessionSkipped.push({ student: "-", reason: "jalankan migrasi 011_faseC_billing.sql" });
      } else {
        throw attendanceError;
      }
    } else {
      for (const row of attendanceRows ?? []) {
        const list = attendanceIdsByStudent.get(row.student_id) ?? [];
        list.push(row.id);
        attendanceIdsByStudent.set(row.student_id, list);
      }
      const counts = new Map<string, number>();
      for (const [studentId, ids] of attendanceIdsByStudent) counts.set(studentId, ids.length);

      const built = buildPerSessionDrafts(activeStudents, plans, counts);
      perSessionDrafts = built.drafts;
      perSessionSkipped.push(...built.skipped);
      perSessionUnits = perSessionDrafts.reduce((sum, d) => sum + d.quantity, 0);
      perSessionStudents = perSessionDrafts.length;
    }

    if (monthly.drafts.length === 0 && perSessionDrafts.length === 0) {
      return NextResponse.json({
        success: true, created: 0, total: 0,
        skipped: monthly.skipped,
        perSession: { ready: perSessionReady, students: 0, units: 0, skipped: perSessionSkipped },
        message: "Tidak ada tagihan baru untuk periode ini.",
      });
    }

    // Jatuh tempo: ikuti Default Jatuh Tempo di Akun, tapi jangan pernah di masa lalu.
    const dueDay = Math.min(Math.max(Number(settings?.default_due_day) || 10, 1), 28);
    const todayJakarta = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    const candidate = `${period}-${String(dueDay).padStart(2, "0")}`;
    const dueDate = candidate < todayJakarta ? todayJakarta : candidate;

    const monthlyPayload = monthly.drafts.map((d) => ({
      tenant_id: profile.tenant_id,
      student_id: d.student_id,
      period,
      description: d.description,
      amount: d.amount,
      quantity: 1,
      unit_amount: d.amount,
      due_date: dueDate,
      status: "UNPAID",
      source_type: "AUTOMATIC",
      calculation_status: "FINAL",
      invoice_no: generateInvoiceNo(),
    }));

    let monthlyTotal = 0;
    if (monthlyPayload.length > 0) {
      const { error } = await supabaseAdmin.from("fees").insert(monthlyPayload);
      if (error) throw error;
      monthlyTotal = monthlyPayload.reduce((sum, p) => sum + p.amount, 0);
    }

    let perSessionTotal = 0;
    if (perSessionDrafts.length > 0) {
      const payload = perSessionDrafts.map((d) => ({
        tenant_id: profile.tenant_id,
        student_id: d.student_id,
        period,
        description: d.description,
        amount: d.amount,
        quantity: d.quantity,
        unit_amount: d.unit_amount,
        due_date: dueDate,
        status: "UNPAID",
        source_type: "ATTENDANCE",
        calculation_status: "FINAL",
        invoice_no: generateInvoiceNo(),
      }));

      const { data: inserted, error } = await supabaseAdmin
        .from("fees")
        .insert(payload)
        .select("id, student_id") as { data: { id: string; student_id: string }[] | null; error: { message: string } | null };
      if (error) throw error;

      // Tandai absensi yang sudah masuk tagihan supaya tidak tertagih dua kali.
      const feeByStudent = new Map((inserted ?? []).map((f) => [f.student_id, f.id]));
      for (const draft of perSessionDrafts) {
        const feeId = feeByStudent.get(draft.student_id);
        if (!feeId) continue;
        const ids = attendanceIdsByStudent.get(draft.student_id) ?? [];
        if (ids.length === 0) continue;
        const { error: linkError } = await supabaseAdmin
          .from("attendance")
          .update({ fee_id: feeId })
          .in("id", ids);
        if (linkError) throw linkError;
      }

      perSessionCreated = payload.length;
      perSessionTotal = payload.reduce((sum, p) => sum + p.amount, 0);
    }

    return NextResponse.json({
      success: true,
      created: monthlyPayload.length + perSessionCreated,
      monthlyCreated: monthlyPayload.length,
      monthlyTotal,
      perSession: {
        ready: perSessionReady,
        created: perSessionCreated,
        students: perSessionStudents,
        units: perSessionUnits,
        total: perSessionTotal,
        skipped: perSessionSkipped,
      },
      total: monthlyTotal + perSessionTotal,
      period,
      dueDate,
      skipped: monthly.skipped,
      message: `${monthlyPayload.length + perSessionCreated} tagihan dibuat.`,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat membuat tagihan." },
      { status: 500 }
    );
  }
}
