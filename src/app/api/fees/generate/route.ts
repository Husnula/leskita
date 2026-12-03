import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";
import { getSubscriptionInfo } from "@/lib/subscription";
import { generateInvoiceNo } from "@/lib/format";
import { buildMonthlyDrafts, type PlanRow, type StudentRow } from "@/lib/fees";

export const runtime = "edge";

type TenantRow = {
  status: string;
  trial_end: string | null;
  subscription_end: string | null;
  extra_students: number | null;
  plan: { name: string; student_limit: number } | null;
};

// POST /api/fees/generate — buat tagihan bulanan dari tarif katalog (server-side).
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
      .select("id, name, fee_amount, fee_type, pricing_plan_id")
      .eq("tenant_id", profile.tenant_id)
      .eq("status", "ACTIVE") as { data: StudentRow[] | null };

    const activeStudents = students ?? [];
    if (activeStudents.length === 0) {
      return NextResponse.json({
        success: true, created: 0, total: 0,
        skipped: { perSession: [], noFee: [], existing: [] },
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

    const { data: existingFees } = await supabaseAdmin
      .from("fees")
      .select("student_id")
      .eq("tenant_id", profile.tenant_id)
      .eq("period", period) as { data: { student_id: string }[] | null };
    const existingIds = new Set((existingFees ?? []).map((f) => f.student_id));

    const { drafts, skipped } = buildMonthlyDrafts(activeStudents, plans, planUsage, existingIds);

    if (drafts.length === 0) {
      return NextResponse.json({
        success: true, created: 0, total: 0, skipped,
        message: "Tidak ada tagihan baru untuk periode ini.",
      });
    }

    // Jatuh tempo: ikuti Default Jatuh Tempo di Akun, tapi jangan pernah di masa lalu.
    const { data: settings } = await supabaseAdmin
      .from("teacher_settings")
      .select("default_due_day")
      .eq("tenant_id", profile.tenant_id)
      .maybeSingle() as { data: { default_due_day: number | null } | null };
    const dueDay = Math.min(Math.max(Number(settings?.default_due_day) || 10, 1), 28);
    const todayJakarta = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    const candidate = `${period}-${String(dueDay).padStart(2, "0")}`;
    const dueDate = candidate < todayJakarta ? todayJakarta : candidate;

    const payload = drafts.map((d) => ({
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

    const { error: insertError } = await supabaseAdmin.from("fees").insert(payload);
    if (insertError) throw insertError;

    const total = payload.reduce((sum, p) => sum + p.amount, 0);
    return NextResponse.json({
      success: true,
      created: payload.length,
      total,
      period,
      dueDate,
      skipped,
      message: `${payload.length} tagihan dibuat.`,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat membuat tagihan." },
      { status: 500 }
    );
  }
}
