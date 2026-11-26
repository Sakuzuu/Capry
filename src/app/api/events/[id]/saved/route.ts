import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };
async function account(id: string) {
  if (!uuid.test(id)) return { error: NextResponse.json({ error: "Evento inválido." }, { status: 400, headers }) };
  const client = await createClient();
  const auth = await client.auth.getUser();
  if (auth.error || !auth.data.user || auth.data.user.is_anonymous) return { error: NextResponse.json({ error: "Inicia sesión para guardar fiestas." }, { status: 401, headers }) };
  return { client, user: auth.data.user };
}
export async function GET(_request: NextRequest, { params }: Context) {
  const { id } = await params, auth = await account(id);
  if (auth.error) return auth.error;
  const result = await auth.client!.from("saved_events").select("event_id").eq("event_id", id).eq("user_id", auth.user!.id).maybeSingle();
  return result.error ? NextResponse.json({ error: "No se pudieron leer tus guardados." }, { status: 503, headers }) : NextResponse.json({ saved: Boolean(result.data) }, { headers });
}
export async function POST(request: NextRequest, { params }: Context) {
  let origin = ""; try { origin = new URL(request.headers.get("origin") || "").host; } catch { /* rejected below */ }
  if (!origin || origin !== request.headers.get("host")) return NextResponse.json({ error: "Solicitud no permitida." }, { status: 403, headers });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return NextResponse.json({ error: "Formato inválido." }, { status: 415, headers });
  let data: unknown; try { data = await request.json(); } catch { data = null; }
  if (!data || typeof data !== "object" || Array.isArray(data) || typeof (data as { saved?: unknown }).saved !== "boolean") return NextResponse.json({ error: "Datos inválidos." }, { status: 400, headers });
  const { id } = await params, auth = await account(id);
  if (auth.error) return auth.error;
  const client = auth.client!, userId = auth.user!.id, saved = (data as { saved: boolean }).saved;
  if (saved) {
    const details = await client.rpc("event_details", { p_event_id: id });
    if (details.error) return NextResponse.json({ error: "No se pudo consultar la fiesta." }, { status: 503, headers });
    if (!details.data?.[0]) return NextResponse.json({ error: "Fiesta no encontrada." }, { status: 404, headers });
  }
  const result = saved
    ? await client.from("saved_events").upsert({ user_id: userId, event_id: id }, { onConflict: "user_id,event_id", ignoreDuplicates: true })
    : await client.from("saved_events").delete().eq("event_id", id).eq("user_id", userId);
  return result.error ? NextResponse.json({ error: "No se pudo guardar el cambio. Inténtalo de nuevo." }, { status: 503, headers }) : NextResponse.json({ saved }, { headers });
}
