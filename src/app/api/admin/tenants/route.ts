import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "edge";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

type AdminClient = NonNullable<ReturnType<typeof getAdminClient>>;

async function requireAdmin(
  request: Request,
  supabaseAdmin: AdminClient
): Promise<{ error: NextResponse } | { user: { id: string } }> {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return { error: NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 }) };

  const { data: { user }, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !user) {
    return { error: NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 }) };
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle() as { data: { role: string } | null };

  if (profile?.role !== "ADMIN") {
    return { error: NextResponse.json({ success: false, message: "Akses ditolak." }, { status: 403 }) };
  }

  return { user };
}

export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLE_KEY belum diset di environment server." }, { status: 500 });
  }

  const auth = await requireAdmin(request, supabaseAdmin);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const {
      workspaceName,
      teacherName,
      email,
      planId,
      status,
      password,
      teacherPhone,
      durationMonths,
      subscriptionEnd,
      extraStudents,
      adminNote,
    } = body as {
      workspaceName: string;
      teacherName: string;
      email: string;
      planId: string | null;
      status: string;
      password?: string;
      teacherPhone?: string;
      durationMonths?: number;
      subscriptionEnd?: string | null;
      extraStudents?: number;
      adminNote?: string;
    };

    if (!workspaceName?.trim() || !teacherName?.trim() || !email?.trim()) {
      return NextResponse.json({ success: false, message: "Nama guru, workspace, dan email wajib diisi." }, { status: 400 });
    }

    const authData = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password: password || "Password123!",
      email_confirm: true,
    });
    if (authData.error) throw authData.error;

    const userId = authData.data.user.id;

    const effectiveStatus = status || "TRIAL";
    let trialEnd: string | null = null;
    if (effectiveStatus === "TRIAL") {
      let trialDays = 7;
      if (planId) {
        const { data: planRow } = await supabaseAdmin
          .from("plans")
          .select("features")
          .eq("id", planId)
          .maybeSingle() as { data: { features: { trial_days?: number } | null } | null };
        if (planRow?.features?.trial_days && Number(planRow.features.trial_days) > 0) {
          trialDays = Number(planRow.features.trial_days);
        }
      }
      trialEnd = new Date(Date.now() + trialDays * 86400000).toISOString();
    }

    let resolvedSubEnd: string | null = subscriptionEnd || null;
    if (effectiveStatus === "ACTIVE" && !resolvedSubEnd && durationMonths && durationMonths > 0) {
      const end = new Date();
      end.setMonth(end.getMonth() + Number(durationMonths));
      resolvedSubEnd = end.toISOString();
    }

    const { data: tenantData, error: tenantError } = await supabaseAdmin
      .from("tenants")
      .insert({
        teacher_user_id: userId,
        workspace_name: workspaceName.trim(),
        status: effectiveStatus,
        plan_id: planId || null,
        trial_end: trialEnd,
        subscription_end: resolvedSubEnd,
        teacher_phone: teacherPhone?.trim() || null,
        extra_students: Number(extraStudents) || 0,
        admin_note: adminNote?.trim() || null,
      })
      .select("id")
      .single();

    if (tenantError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw tenantError;
    }

    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: userId,
      tenant_id: tenantData.id,
      name: teacherName.trim(),
      email: email.trim().toLowerCase(),
      role: "TEACHER",
    });

    if (profileError) {
      await supabaseAdmin.from("tenants").delete().eq("id", tenantData.id);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw profileError;
    }

    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      tenant_id: tenantData.id,
      actor_id: auth.user.id,
      action: "INSERT",
      table_name: "tenants",
      record_id: tenantData.id,
      old_data: null,
      new_data: {
        workspace_name: workspaceName.trim(),
        status: effectiveStatus,
        plan_id: planId || null,
        trial_end: trialEnd,
        subscription_end: resolvedSubEnd,
        extra_students: Number(extraStudents) || 0,
      },
    });
    if (auditError) console.error("audit log tenants:", auditError.message);

    return NextResponse.json({ success: true, message: "Guru berhasil ditambahkan!" });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan sistem." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLE_KEY belum diset di environment server." }, { status: 500 });
  }

  const auth = await requireAdmin(request, supabaseAdmin);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json();
    const {
      tenantId,
      planId,
      status,
      endDate,
      teacherPhone,
      extraStudents,
      adminNote,
    } = body as {
      tenantId?: string;
      planId?: string | null;
      status?: string;
      endDate?: string | null;
      teacherPhone?: string;
      extraStudents?: number;
      adminNote?: string;
    };

    if (!tenantId) {
      return NextResponse.json({ success: false, message: "tenantId wajib diisi." }, { status: 400 });
    }
    if (!status || !["TRIAL", "ACTIVE", "SUSPENDED"].includes(status)) {
      return NextResponse.json({ success: false, message: "Status akun tidak valid." }, { status: 400 });
    }

    // Tanggal dari <input type="date"> adalah tanggal WIB, jadi pakai offset +07:00
    // (edge runtime berjalan di UTC, jangan andalkan timezone server).
    const endIso = endDate ? new Date(`${endDate}T23:59:59+07:00`).toISOString() : null;
    if (endDate && Number.isNaN(new Date(endIso as string).getTime())) {
      return NextResponse.json({ success: false, message: "Tanggal berakhir tidak valid." }, { status: 400 });
    }

    const { data: before } = await supabaseAdmin
      .from("tenants")
      .select("plan_id, status, trial_end, subscription_end, extra_students, teacher_phone, admin_note")
      .eq("id", tenantId)
      .maybeSingle();

    const patch = {
      plan_id: planId || null,
      status,
      teacher_phone: teacherPhone?.trim() || null,
      extra_students: Number(extraStudents) || 0,
      admin_note: adminNote?.trim() || null,
      ...(status === "TRIAL" ? { trial_end: endIso } : { subscription_end: endIso }),
    };

    const { data, error } = await supabaseAdmin
      .from("tenants")
      .update(patch)
      .eq("id", tenantId)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ success: false, message: "Tenant tidak ditemukan." }, { status: 404 });
    }

    // Jejak audit perubahan langganan/kuota (actor = admin yang login).
    const { error: auditError } = await supabaseAdmin.from("audit_logs").insert({
      tenant_id: tenantId,
      actor_id: auth.user.id,
      action: "UPDATE",
      table_name: "tenants",
      record_id: tenantId,
      old_data: before ?? null,
      new_data: patch,
    });
    if (auditError) console.error("audit log tenants:", auditError.message);

    return NextResponse.json({ success: true, message: "Langganan dan akun guru diperbarui." });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat memperbarui akun." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "SUPABASE_SERVICE_ROLE_KEY belum diset di environment server." }, { status: 500 });
  }

  const auth = await requireAdmin(request, supabaseAdmin);
  if ("error" in auth) return auth.error;

  try {
    const body = await request.json().catch(() => ({}));
    const tenantId = (body as { tenantId?: string }).tenantId || new URL(request.url).searchParams.get("id");
    if (!tenantId) {
      return NextResponse.json({ success: false, message: "tenantId wajib diisi." }, { status: 400 });
    }

    const { data: tenant, error: fetchError } = await supabaseAdmin
      .from("tenants")
      .select("teacher_user_id")
      .eq("id", tenantId)
      .single();

    if (fetchError || !tenant) {
      return NextResponse.json({ success: false, message: "Tenant tidak ditemukan." }, { status: 404 });
    }

    // Hapus tabel anak sesuai urutan dependensi (tidak ada ON DELETE CASCADE)
    const childTables = [
      "audit_logs",
      "class_members",
      "attendance",
      "reports",
      "fees",
      "schedule_rules",
      "sessions",
      "classes",
      "students",
      "teacher_settings",
      "profiles",
    ] as const;

    for (const table of childTables) {
      const { error } = await supabaseAdmin.from(table).delete().eq("tenant_id", tenantId);
      if (error) {
        const msg = error.message || "";
        const isMissingTable =
          error.code === "PGRST205" ||
          error.code === "42P01" ||
          msg.includes("Could not find the table") ||
          msg.includes("does not exist");
        if (!isMissingTable) throw new Error(`Gagal menghapus ${table}: ${msg}`);
      }
    }

    // Trigger audit di students/fees/sessions membuat baris audit baru selama
    // penghapusan di atas, jadi bersihkan sekali lagi sebelum menghapus tenant.
    await supabaseAdmin.from("audit_logs").delete().eq("tenant_id", tenantId);

    const { error: tenantDelError } = await supabaseAdmin.from("tenants").delete().eq("id", tenantId);
    if (tenantDelError) throw tenantDelError;

    let warning = "";

    if (tenant.teacher_user_id) {
      // Satu akun guru bisa punya lebih dari satu tenant. Menghapus auth user
      // saat tenant lain masih mereferensikannya akan gagal ("Database error
      // deleting user"), jadi periksa dulu.
      const { data: otherTenants } = await supabaseAdmin
        .from("tenants")
        .select("id")
        .eq("teacher_user_id", tenant.teacher_user_id);

      if (otherTenants && otherTenants.length > 0) {
        warning = " Akun login guru tidak dihapus karena masih memiliki workspace lain.";
      } else {
        // Bersihkan referensi sisa yang bisa memblokir delete auth user.
        await supabaseAdmin.from("audit_logs").delete().eq("actor_id", tenant.teacher_user_id);

        const { error: deleteUserError } = await supabaseAdmin.auth.admin.deleteUser(tenant.teacher_user_id);
        if (deleteUserError && !deleteUserError.message.toLowerCase().includes("not found")) {
          warning = ` Akun login guru gagal dihapus: ${deleteUserError.message}`;
        }
      }
    }

    return NextResponse.json({ success: true, message: "Workspace guru beserta seluruh datanya berhasil dihapus." + warning });
  } catch (error: unknown) {
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Terjadi kesalahan saat menghapus tenant." },
      { status: 500 }
    );
  }
}
