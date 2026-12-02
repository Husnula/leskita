import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "edge";
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 500 });
  }
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  }
  const supabase = createClient(supabaseUrl, serviceKey);
  const nowIso = new Date().toISOString();
  const { data: trialData, error: trialErr } = await supabase
    .from("tenants")
    .update({ status: "SUSPENDED" } as never)
    .eq("status", "TRIAL")
    .lt("trial_end", nowIso)
    .select("id");
  if (trialErr) return NextResponse.json({ error: trialErr.message }, { status: 500 });

  const { data: subData, error: subErr } = await supabase
    .from("tenants")
    .update({ status: "SUSPENDED" } as never)
    .eq("status", "ACTIVE")
    .lt("subscription_end", nowIso)
    .select("id");
  if (subErr) return NextResponse.json({ error: subErr.message }, { status: 500 });

  const suspendedTrials = (trialData as { id: string }[] | null)?.length ?? 0;
  const suspendedSubs = (subData as { id: string }[] | null)?.length ?? 0;
  return NextResponse.json({
    suspended: suspendedTrials + suspendedSubs,
    suspendedTrials,
    suspendedSubscriptions: suspendedSubs,
    at: nowIso,
  });
}
export async function POST(request: Request) { return GET(request); }