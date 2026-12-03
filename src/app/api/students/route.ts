import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";
import { getSubscriptionInfo } from "@/lib/subscription";

export const runtime = "edge";

// POST /api/students — buat siswa baru dengan pengecekan kuota di server.
// Kuota = limit paket + tambahan blok, dihitung dari SEMUA siswa (aktif + nonaktif).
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
    const body = await request.json();
    const rawFeeType = String(body.fee_type ?? "MONTHLY");
    const feeType = rawFeeType === "PER_SESSION" ? "PER_SESSION" : "MONTHLY";
    const pricingPlanId = body.pricing_plan_id ? String(body.pricing_plan_id) : null;

    // Tarif katalog harus milik tenant ini — jangan percaya id dari body.
    let planId: string | null = pricingPlanId;
    if (pricingPlanId) {
      const { data: plan } = await supabaseAdmin
        .from("pricing_plans")
        .select("id")
        .eq("id", pricingPlanId)
        .eq("tenant_id", profile.tenant_id)
        .maybeSingle() as { data: { id: string } | null };
      // Kalau tidak ketemu (atau tabel belum ada karena migrasi 010 belum jalan),
      // simpan sebagai tarif manual tanpa relasi.
      if (!plan) planId = null;
    }

    const student = {
      name: String(body.name ?? "").trim(),
      grade: body.grade ? String(body.grade).trim() : null,
      subject: String(body.subject ?? "").trim(),
      parent_name: String(body.parent_name ?? "").trim(),
      parent_email: String(body.parent_email ?? "").trim().toLowerCase(),
      phone: body.phone ? String(body.phone).trim() : null,
      parent_phone: body.phone ? String(body.phone).trim() : null,
      fee_amount: Number(body.fee_amount) || 0,
      fee_type: feeType,
      pricing_plan_id: planId,
      discount_amount: Math.max(Number(body.discount_amount) || 0, 0),
      family_id: body.family_id ? String(body.family_id) : null,
      start_date: body.start_date ? String(body.start_date) : null,
      status: "ACTIVE",
    };

    if (!student.name || !student.subject || !student.parent_name) {
      return NextResponse.json({ success: false, message: "Nama, mapel, dan nama wali wajib diisi." }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.parent_email)) {
      return NextResponse.json({ success: false, message: "Email wali tidak valid." }, { status: 400 });
    }

    if (student.family_id) {
      const { data: family } = await supabaseAdmin.from("students").select("id").eq("id", student.family_id).eq("tenant_id", profile.tenant_id).maybeSingle();
      if (!family) return NextResponse.json({ success: false, message: "Keluarga tidak ditemukan di workspace ini." }, { status: 400 });
    }
    const { data: tenant } = await supabaseAdmin
      .from("tenants")
      .select("status, trial_end, subscription_end, extra_students, plan:plan_id(name, student_limit)")
      .eq("id", profile.tenant_id)
      .maybeSingle() as {
        data: {
          status: string;
          trial_end: string | null;
          subscription_end: string | null;
          extra_students: number | null;
          plan: { name: string; student_limit: number } | null;
        } | null;
      };

    if (!tenant) {
      return NextResponse.json({ success: false, message: "Workspace tidak ditemukan." }, { status: 404 });
    }

    // Mode baca saja: jangan sampai API ini jadi jalan pintas melewati RLS.
    const sub = getSubscriptionInfo(tenant);
    if (sub.isExpired) {
      return NextResponse.json(
        { success: false, message: "Masa aktif sudah berakhir. Akun dalam mode baca saja — hubungi admin untuk aktivasi." },
        { status: 403 }
      );
    }

    const { count, error: countError } = await supabaseAdmin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", profile.tenant_id);
    if (countError) throw countError;

    const used = count ?? 0;
    if (used >= sub.quotaLimit) {
      return NextResponse.json(
        {
          success: false,
          message: `Kuota siswa penuh (${used}/${sub.quotaLimit}). Siswa nonaktif tetap dihitung — tambah kuota atau upgrade paket untuk mendaftarkan siswa baru.`,
        },
        { status: 403 }
      );
    }

    // Kolom opsional dari migrasi 010/011/012 bisa belum ada di database lama.
    // Jangan sampai penambahan siswa gagal total — simpan tanpa kolom tersebut.
    const optionalColumns = ["pricing_plan_id", "discount_amount", "family_id"];
    let insertPayload: Record<string, unknown> = { ...student, tenant_id: profile.tenant_id };
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabaseAdmin
        .from("students")
        .insert(insertPayload)
        .select("id")
        .single() as { data: { id: string } | null; error: { message: string } | null };

      if (!error && data) {
        return NextResponse.json({ success: true, id: data.id, message: "Data siswa disimpan." });
      }
      const missing = error ? optionalColumns.find((col) => error.message.includes(col)) : undefined;
      if (!missing) throw error ?? new Error("Data siswa tidak tersimpan.");
      const nextPayload = { ...insertPayload };
      delete nextPayload[missing];
      insertPayload = nextPayload;
    }

    throw new Error("Data siswa tidak tersimpan.");
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat menyimpan siswa." },
      { status: 500 }
    );
  }
}
