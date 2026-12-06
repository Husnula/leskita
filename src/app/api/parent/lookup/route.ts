import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/api-auth";
import { isValidAccessCode, normalizeAccessCode } from "@/lib/students";
import { clientIp, rateLimited } from "@/lib/rate-limit";
import { loadParentPortal } from "@/lib/parent-portal";

export const runtime = "edge";

// Portal orang tua: satu kode = satu siswa. Tanpa email, tanpa password.
export async function POST(request: Request) {
  const supabaseAdmin = getAdminClient();
  if (!supabaseAdmin) {
    return NextResponse.json({ success: false, message: "Server belum dikonfigurasi." }, { status: 500 });
  }

  if (rateLimited("parent:" + clientIp(request))) {
    return NextResponse.json({ success: false, message: "Terlalu banyak percobaan. Coba lagi 1 menit." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ success: false, message: "Permintaan tidak valid." }, { status: 400 });
  }

  const code = normalizeAccessCode(body.code);
  if (!isValidAccessCode(code)) {
    return NextResponse.json(
      { success: false, message: "Format kode belum benar. Contoh: LK-8F3K2A." },
      { status: 400 }
    );
  }

  const result = await loadParentPortal(supabaseAdmin, code);
  if (!result.ok) {
    return NextResponse.json({ success: false, message: result.message }, { status: result.status });
  }

  const { data } = result;
  return NextResponse.json({
    success: true,
    ...data,
    student: {
      ...data.student,
      workspace_name: data.student.workspaceName,
    },
    subjects: data.student.subjects,
  });
}
