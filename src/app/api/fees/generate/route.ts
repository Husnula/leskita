import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";
import { getSubscriptionInfo } from "@/lib/subscription";
import { generateInvoiceNo } from "@/lib/format";
import { buildMonthlyDrafts, buildPerSessionDraftsBySubject, mergePerSessionIntoMonthly, type ClassFeeRow, type PlanRow, type StudentRow } from "@/lib/fees";
import { formatRupiah } from "@/lib/format";
import type { SubjectFeeRow } from "@/lib/students";

export const runtime = "edge";

type TenantRow = {
  status: string;
  trial_end: string | null;
  subscription_end: string | null;
  extra_students: number | null;
  plan: { name: string; student_limit: number } | null;
};

type AttendanceRow = { id: string; student_id: string; charge_amount: number | null; sessions: { subject: string | null } | null };

function monthBounds(period: string) {
  const [y, m] = period.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return {
    startIso: new Date(`${period}-01T00:00:00+07:00`).toISOString(),
    endIso: new Date(`${next}-01T00:00:00+07:00`).toISOString(),
  };
}

// POST /api/fees/generate — tagihan bulanan dari tarif + tagihan per sesi dari absensi.
// + fitur family billing: siswa sama family_id mendapat 1 invoice bersama.
export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLEKEY belum diset di environment server." }, { status: 500 });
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
      .eq("status", "ACTIVE") as { data: (StudentRow & { family_id?: string })[] | null };

    const activeStudents = students ?? [];
    if (activeStudents.length === 0) {
      return NextResponse.json({
        success: true, created: 0, total: 0,
        skipped: { perSession: [], noFee: [], existing: [] },
        perSession: { ready: true, students: 0, units: 0, skipped: [] },
        message: "Tidak ada siswa aktif.",
      });
    }

    // Mapel terdaftar per siswa = sumber tarif bulanan & per sesi (Fase E/F).
    // Kalau migrasi 015 belum jalan, peta kosong dan tarif jatuh ke snapshot siswa.
    const enrollmentsByStudent = new Map<string, SubjectFeeRow[]>();
    const enrollmentPlanIds = new Set<string>();
    const { data: enrollmentRows, error: enrollmentError } = await supabaseAdmin
      .from("student_subjects")
      .select("student_id, subject, pricing_plan_id, fee_type, fee_amount")
      .eq("tenant_id", profile.tenant_id)
      .eq("status", "ACTIVE") as {
      data: (SubjectFeeRow & { student_id: string })[] | null;
      error: { message: string } | null;
    };
    if (!enrollmentError) {
      for (const row of enrollmentRows ?? []) {
        const list = enrollmentsByStudent.get(row.student_id) ?? [];
        list.push(row);
        enrollmentsByStudent.set(row.student_id, list);
        if (row.pricing_plan_id) enrollmentPlanIds.add(row.pricing_plan_id);
      }
    }

    // Kelas grup: tarif per peserta (class_members) ikut ditagihkan bulanan.
    // Tanpa ini, Tono yang ikut "Kelas Fokus TKA" tidak pernah ditagih kelasnya.
    const classFeesByStudent = new Map<string, ClassFeeRow[]>();
    const { data: memberRows } = await supabaseAdmin
      .from("class_members")
      .select("student_id, fee_type, fee_amount, class_id, classes!inner(name, subject, default_fee_amount, status)")
      .eq("tenant_id", profile.tenant_id)
      .eq("status", "ACTIVE") as {
      data: {
        student_id: string;
        fee_type: string | null;
        fee_amount: number | null;
        class_id: string;
        classes: { name: string; subject: string; default_fee_amount: number | null; status: string } | null;
      }[] | null;
    };
    for (const row of memberRows ?? []) {
      if (!row.classes || row.classes.status !== "ACTIVE") continue;
      const list = classFeesByStudent.get(row.student_id) ?? [];
      list.push({
        class_id: row.class_id,
        class_name: row.classes.name,
        subject: row.classes.subject,
        fee_type: row.fee_type,
        // Tarif peserta kosong → pakai tarif default kelas.
        fee_amount: Number(row.fee_amount) || Number(row.classes.default_fee_amount) || 0,
      });
      classFeesByStudent.set(row.student_id, list);
    }

    const planIds = Array.from(new Set([
      ...activeStudents.map((s) => s.pricing_plan_id).filter((x): x is string => Boolean(x)),
      ...enrollmentPlanIds,
    ]));
    let plans: PlanRow[] = [];
    if (planIds.length > 0) {
      const { data: planRows } = await supabaseAdmin
        .from("pricing_plans")
        .select("id, name, amount, billing_type, group_billing, applies_to")
        .eq("tenant_id", profile.tenant_id)
        .in("id", planIds) as { data: PlanRow[] | null };
      plans = planRows ?? [];
    }

    // Jumlah pendaftaran aktif per tarif, untuk pembagian patungan per mapel.
    const planUsage = new Map<string, number>();
    for (const row of enrollmentRows ?? []) {
      if (!row.pricing_plan_id) continue;
      planUsage.set(row.pricing_plan_id, (planUsage.get(row.pricing_plan_id) ?? 0) + 1);
    }
    if (enrollmentError) {
      for (const s of activeStudents) {
        if (!s.pricing_plan_id) continue;
        planUsage.set(s.pricing_plan_id, (planUsage.get(s.pricing_plan_id) ?? 0) + 1);
      }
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
    const { data: linked, error: linkReadError } = await supabaseAdmin.from("fee_student_link").select("student_id, fees!inner(tenant_id, period)").eq("fees.tenant_id", profile.tenant_id).eq("fees.period", period) as { data: { student_id: string }[] | null; error: { message: string } | null };
    if (linkReadError) throw linkReadError;
    for (const row of linked ?? []) existingIds.add(row.student_id);

    const monthly = buildMonthlyDrafts(activeStudents, plans, planUsage, existingIds, {
      period,
      prorate: Boolean(settings?.prorate_first_month),
    }, enrollmentsByStudent, classFeesByStudent);

    // --- Kelompokkan siswa per family untuk grouping tagihan ---
    // Map: family_id -> daftar student index di activeStudents
    const studentToFamily = new Map<string, string>(); // student_id -> family_id
    for (let i = 0; i < activeStudents.length; i++) {
      const s = activeStudents[i];
      const fam = s.family_id ?? `ind_${s.id}`; // tiap siswa tanpa family_id tetap punya group sendiri
      studentToFamily.set(s.id, fam);
    }

    // --- Tagihan per sesi: hanya absensi yang belum pernah ditagih ---
    let perSessionReady = true;
    const perSessionSkipped: { student: string; reason: string }[] = [];
    let perSessionCreated = 0;
    let perSessionUnits = 0;
    let perSessionStudents = 0;

    const { startIso, endIso } = monthBounds(period);
    const { data: attendanceRows, error: attendanceError } = await supabaseAdmin
      .from("attendance")
      .select("id, student_id, charge_amount, sessions!inner(start_at, subject)")
      .eq("tenant_id", profile.tenant_id)
      .eq("billable", true)
      .is("fee_id", null)
      .gte("sessions.start_at", startIso)
      .lt("sessions.start_at", endIso) as { data: AttendanceRow[] | null; error: { message: string } | null };

    let perSessionDrafts: ReturnType<typeof buildPerSessionDraftsBySubject>["drafts"] = [];

    if (attendanceError) {
      if (attendanceError.message.includes("fee_id")) {
        perSessionReady = false;
        perSessionSkipped.push({ student: "-", reason: "jalankan migrasi 011_faseC_billing.sql" });
      } else {
        throw attendanceError;
      }
    } else {
      const built = buildPerSessionDraftsBySubject(
        activeStudents,
        enrollmentsByStudent,
        (attendanceRows ?? []).map((row) => ({
          id: row.id,
          student_id: row.student_id,
          subject: row.sessions?.subject ?? null,
          charge_amount: row.charge_amount,
        }))
      );
      perSessionDrafts = built.drafts;
      perSessionSkipped.push(...built.skipped);
      perSessionUnits = perSessionDrafts.reduce((sum, d) => sum + d.quantity, 0);
      perSessionStudents = perSessionDrafts.length;
    }

    // Siswa bermapel bulanan + per sesi tetap satu tagihan: gabung nominal sesi
    // ke draft bulanan, dan ingat baris absensi yang ikut terbayar.
    const mergedAttendanceIds = new Map<string, string[]>();
    let mergedUnits = 0;
    let mergedTotal = 0;
    for (const draft of perSessionDrafts) {
      const monthlyDraft = monthly.drafts.find((m) => m.student_id === draft.student_id);
      if (!monthlyDraft) continue;
      mergedAttendanceIds.set(draft.student_id, draft.attendance_ids ?? []);
      mergedUnits += draft.quantity;
      mergedTotal += draft.gross ?? draft.amount;
    }
    perSessionDrafts = mergePerSessionIntoMonthly(monthly.drafts, perSessionDrafts);
    perSessionUnits = perSessionDrafts.reduce((sum, d) => sum + d.quantity, 0);
    perSessionStudents = perSessionDrafts.length + mergedAttendanceIds.size;

    if (monthly.drafts.length === 0 && perSessionDrafts.length === 0) {
      return NextResponse.json({
        success: true, created: 0, total: 0,
        skipped: monthly.skipped,
        perSession: { ready: perSessionReady, students: 0, units: 0, mergedUnits: 0, mergedTotal: 0, skipped: perSessionSkipped },
        message: "Tidak ada tagihan baru untuk periode ini.",
      });
    }

    // Jatuh tempo: ikuti Default Jatuh Tempo di Akun, tapi jangan pernah di masa lalu.
    const dueDay = Math.min(Math.max(Number(settings?.default_due_day) || 10, 1), 28);
    const todayJakarta = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    const candidate = `${period}-${String(dueDay).padStart(2, "0")}`;
    const dueDate = candidate < todayJakarta ? todayJakarta : candidate;

    // --- Build monthly fees dengan family grouping ---
    // Untuk setiap family group, kita akan membuat 1 fee jika ada multiple students,
    // atau fee per siswa jika hanya 1.
    const familyTotal = new Map<string, number>(); // total amount per family
    const billedFamilyGroups = new Map<
      string,
      { student_id: string; student_name: string; amount: number; discount: number; description: string }[]
    >();

    for (let i = 0; i < activeStudents.length; i++) {
      const s = activeStudents[i];
      const fam = studentToFamily.get(s.id) ?? `ind_${s.id}`;

      // Cek apakah ini draft bulanan untuk siswa ini
      const existingDraftIdx = monthly.drafts.findIndex(d => d.student_id === s.id);
      if (existingDraftIdx === -1) continue; // lewati jika tidak ada draft (per sesi, no fee, etc.)

      const draft = monthly.drafts[existingDraftIdx];

      if (!familyTotal.has(fam)) familyTotal.set(fam, 0);

      familyTotal.set(fam, familyTotal.get(fam)! + draft.amount);

      if (!billedFamilyGroups.has(fam)) billedFamilyGroups.set(fam, []);
      billedFamilyGroups.get(fam)!.push({
        student_id: s.id,
        student_name: s.name,
        amount: draft.amount,
        discount: Number(activeStudents[i].discount_amount) || 0,
        description: draft.description,
      });
    }

    // Buat fee per family group
    let monthlyCreated = 0;
    let monthlyTotal = 0;

    for (const [famId, groupStudents] of billedFamilyGroups) {
      if (groupStudents.length === 0) continue;

      const totalAmount = familyTotal.get(famId)!;

      const finalAmount = totalAmount;

      // Buat deskripsi yang mengisi nama semua siswa di group
      const descParts = groupStudents.map((gs) => `${gs.student_name}: ${formatRupiah(gs.amount)}`);
      const description =
        groupStudents.length > 1
          ? `${descParts.join(" | ")} | (kelompok ${groupStudents.length} anak)`
          : groupStudents[0].description;

      // Deskripsi tiap siswa sudah memuat potongannya masing-masing — jangan
      // mengulang total potongan di akhir deskripsi (dulu tampil dua kali).
      const finalDescription = description;

      // Buat fee tunggal untuk family
      const invoiceNo = generateInvoiceNo();
      const fee: Record<string, unknown> = {
        tenant_id: profile.tenant_id,
        period,
        description: finalDescription,
        amount: finalAmount,
        quantity: 1,
        unit_amount: finalAmount,
        due_date: dueDate,
        status: "UNPAID",
        source_type: "AUTOMATIC",
        calculation_status: "FINAL",
        invoice_no: invoiceNo,
        // family fields
        student_id: groupStudents.length === 1 ? groupStudents[0].student_id : null,
        family_aggregate_id: null, // null buat individu, atau ID family untuk grup
      };

      const { error: insertError } = await supabaseAdmin.from("fees").insert([fee] as never);
      if (insertError) throw insertError;

      // dapatkan feeId yang baru dibuat
      const { data: feeData, error: feeErr } = await supabaseAdmin
        .from("fees")
        .select("id")
        .eq("invoice_no", invoiceNo)
        .single() as { data: { id: string } | null; error: { message: string } | null };
      if (feeErr) throw feeErr;
      if (!feeData) throw new Error("Fee ID not found after insert");

      const feeId = feeData.id;
      monthlyCreated += 1;
      monthlyTotal += finalAmount;

      // Buat linking ke setiap student di family via fee_student_link
      const linkPayload = groupStudents.map((gs) => ({
        fee_id: feeId,
        student_id: gs.student_id,
        amount: gs.amount,
        discount_amount: gs.discount,
      }));
      const { error: linkError } = await supabaseAdmin.from("fee_student_link").insert(linkPayload as never);
      if (linkError) throw linkError;

      // Absensi per sesi yang sudah digabung ke tagihan ini ditandai lunas tagih,
      // supaya Generate berikutnya tidak menagih ulang.
      for (const gs of groupStudents) {
        const ids = mergedAttendanceIds.get(gs.student_id);
        if (!ids?.length) continue;
        const { error: attendanceLinkError } = await supabaseAdmin
          .from("attendance")
          .update({ fee_id: feeId } as never)
          .in("id", ids)
          .is("fee_id", null);
        if (attendanceLinkError) throw attendanceLinkError;
      }
    }

    // --- Per-session drafts: tetap per-siswa ---
    let perSessionTotal = 0;
    if (perSessionDrafts.length > 0) {
      const perSessionPayload = perSessionDrafts.map((d) => ({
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
        .insert(perSessionPayload)
        .select("id, student_id") as { data: { id: string; student_id: string }[] | null; error: { message: string } | null };
      if (error) throw error;

      perSessionCreated = perSessionPayload.length;
      perSessionTotal = perSessionPayload.reduce((sum, p) => sum + p.amount, 0);

      // Tandai absensi yang sudah masuk tagihan supaya tidak ditagih dua kali.
      const feeIdByStudent = new Map((inserted ?? []).map((row) => [row.student_id, row.id]));
      for (const draft of perSessionDrafts) {
        const feeId = feeIdByStudent.get(draft.student_id);
        if (!feeId || !draft.attendance_ids?.length) continue;
        const { error: linkError } = await supabaseAdmin
          .from("attendance")
          .update({ fee_id: feeId } as never)
          .in("id", draft.attendance_ids)
          .is("fee_id", null);
        if (linkError) throw linkError;
      }
    }

    return NextResponse.json({
      success: true,
      created: monthlyCreated + perSessionCreated,
      monthlyCreated,
      monthlyTotal,
      perSession: {
        ready: perSessionReady,
        created: perSessionCreated,
        students: perSessionStudents,
        units: perSessionUnits,
        total: perSessionTotal,
        mergedUnits,
        mergedTotal,
        skipped: perSessionSkipped,
      },
      total: monthlyTotal + perSessionTotal,
      period,
      dueDate,
      skipped: monthly.skipped,
      message: `${monthlyCreated + perSessionCreated} tagihan dibuat.`,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat membuat tagihan." },
      { status: 500 }
    );
  }
}
