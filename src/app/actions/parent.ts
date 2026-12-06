"use server";
import { createClient } from "@supabase/supabase-js";
const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

// Link formulir siswa untuk wali (dibuat guru dari menu pengaturan).
export async function lookupByToken(token: string) {
  if (!token || token.length < 8) return { success: false, message: "Token tidak valid." };
  const { data: setting } = await supabaseAdmin.from('teacher_settings').select('tenant_id').eq('form_token', token).eq('form_enabled', true).maybeSingle() as { data: { tenant_id: string } | null };
  if (!setting) return { success: false, message: "Link tidak aktif." };
  const { data: students } = await supabaseAdmin.from('students').select('id, name, subject').eq('tenant_id', setting.tenant_id).eq('status','ACTIVE').limit(50) as { data: { id: string; name: string; subject: string }[] | null };
  return { success: true, tenant_id: setting.tenant_id, students: students ?? [] };
}
