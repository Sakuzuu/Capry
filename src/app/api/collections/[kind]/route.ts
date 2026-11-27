import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { readCollection } from "@/lib/events/collection";
import { parseCollectionCursor } from "@/lib/events/collection-pagination";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
export async function GET(request: NextRequest, context: { params: Promise<{ kind: string }> }) {
  const { kind } = await context.params;
  if (kind !== "mine" && kind !== "saved") return NextResponse.json({ error: "Lista inválida." }, { status: 400, headers });
  let cursor;
  try { cursor = parseCollectionCursor(request.nextUrl.searchParams.get("cursor")); }
  catch { return NextResponse.json({ error: "Página inválida. Vuelve a abrir tu lista." }, { status: 400, headers }); }
  const client = await createClient(), auth = await client.auth.getUser();
  if (auth.error || !auth.data.user || auth.data.user.is_anonymous) return NextResponse.json({ error: "Tu sesión terminó. Inicia sesión para ver tu lista." }, { status: 401, headers });
  try { return NextResponse.json(await readCollection(client, kind, cursor), { headers }); }
  catch { return NextResponse.json({ error: "No se pudieron cargar las fiestas. Vuelve a intentarlo." }, { status: 503, headers }); }
}
