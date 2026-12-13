import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Suivi de fréquentation (membres connectés) : ouverture d'une page puis temps passé.
 * Corps : { id, path, d } — d en secondes ; sans d, la visite est créée.
 */
export async function POST(request: Request) {
  let body: { id?: unknown; path?: unknown; d?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const id = typeof body.id === "string" && UUID.test(body.id) ? body.id : null;
  const path = typeof body.path === "string" && /^\/[\w\-/:]{0,119}$/.test(body.path) ? body.path : null;
  if (!id || !path) return new Response(null, { status: 400 });

  const supabase = await createClient();
  if (body.d === undefined) {
    await supabase.from("page_views").insert({ id, path });
  } else {
    const d = Math.max(0, Math.min(3600, Math.round(Number(body.d) || 0)));
    await supabase.from("page_views").update({ duration_s: d }).eq("id", id);
  }
  return new Response(null, { status: 204 });
}
