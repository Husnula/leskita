import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Helper bersama untuk route API yang butuh sesi guru + service role.
// Dipakai /api/students dan /api/fees/generate.

export function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export type AdminClient = NonNullable<ReturnType<typeof getAdminClient>>;

export type SessionProfile = { id: string; tenant_id: string; role: string };

export async function requireTeacher(
  request: Request,
  supabaseAdmin: AdminClient
): Promise<{ error: NextResponse } | { profile: SessionProfile }> {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return { error: NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 }) };

  const { data: { user }, error: userErr } = await supabaseAdmin.auth.getUser(token);
  if (userErr || !user) {
    return { error: NextResponse.json({ success: false, message: "Sesi tidak valid." }, { status: 401 }) };
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, tenant_id, role")
    .eq("id", user.id)
    .maybeSingle() as { data: SessionProfile | null };

  if (!profile) {
    return { error: NextResponse.json({ success: false, message: "Profil tidak ditemukan." }, { status: 403 }) };
  }

  return { profile };
}
