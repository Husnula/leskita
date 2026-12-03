import { NextResponse } from "next/server";
import { getAdminClient, requireTeacher } from "@/lib/api-auth";

export const runtime = "edge";

export async function GET(request: Request) {
  const db = getAdminClient();
  if (!db) return NextResponse.json({ message: "Koneksi server belum tersedia." }, { status: 500 });
  const auth = await requireTeacher(request, db);
  if ("error" in auth) return auth.error;
  if (auth.profile.role !== "TEACHER" || !auth.profile.tenant_id) return NextResponse.json({ message: "Akses ditolak." }, { status: 403 });
  const { data, error } = await db.from("schedule_rules").select("*, students(name), classes(name)").eq("tenant_id", auth.profile.tenant_id).order("day_of_week");
  if (error?.code === "PGRST205" || error?.code === "42P01") return NextResponse.json({ ready: false, rules: [], message: "Jadwal rutin belum tersedia. Hubungi pengelola untuk mengaktifkannya." });
  if (error) return NextResponse.json({ message: error.message }, { status: 500 });
  return NextResponse.json({ ready: true, rules: data });
}
