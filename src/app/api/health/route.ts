import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// UptimeRobot target. One cheap query keeps the free Supabase project from pausing after
// a quiet week. Anonymous callers have no table grant, so Postgres answers "permission
// denied" (42501): that still proves the database is up, and no data is ever returned.
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const supabase = await createClient();
    const { error } = await supabase.from("documents").select("id").limit(1);
    if (error && error.code !== "42501") throw error;
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
