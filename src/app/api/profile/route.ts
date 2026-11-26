import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { avatarBucket, avatarLimit, isJpeg, ownAvatarPath, validateNick } from "@/lib/auth/profile-validation";
import { readProfile } from "@/lib/auth/profile";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
export async function GET() {
  const client = await createClient(), auth = await client.auth.getUser();
  if (auth.error || !auth.data.user || auth.data.user.is_anonymous) return NextResponse.json({ error: "Inicia sesión para configurar tu perfil." }, { status: 401, headers });
  try { return NextResponse.json(await readProfile(client, auth.data.user), { headers }); }
  catch { return NextResponse.json({ error: "No se pudo cargar tu perfil." }, { status: 503, headers }); }
}
export async function POST(request: NextRequest) {
  let origin = ""; try { origin = new URL(request.headers.get("origin") || "").host; } catch { /* rejected below */ }
  if (!origin || origin !== request.headers.get("host")) return NextResponse.json({ error: "Solicitud no permitida." }, { status: 403, headers });
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) return NextResponse.json({ error: "Formato inválido." }, { status: 415, headers });
  const client = await createClient(), auth = await client.auth.getUser(), user = auth.data.user;
  if (auth.error || !user || user.is_anonymous) return NextResponse.json({ error: "Inicia sesión para configurar tu perfil." }, { status: 401, headers });
  let uploaded: string | null = null;
  const storage = client.storage.from(avatarBucket);
  try {
    const reader = request.body?.getReader();
    if (!reader) return NextResponse.json({ error: "Faltan los datos." }, { status: 400, headers });
    const chunks: Uint8Array<ArrayBuffer>[] = []; let size = 0;
    for (;;) {
      const next = await reader.read(); if (next.done) break;
      size += next.value.byteLength;
      if (size > avatarLimit + 65536) { await reader.cancel(); return NextResponse.json({ error: "La foto es demasiado grande. Vuelve a seleccionarla." }, { status: 413, headers }); }
      chunks.push(new Uint8Array(next.value));
    }
    const form = await new Response(new Blob(chunks), { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
    const validation = validateNick(form.get("nick"));
    if (validation.error) return NextResponse.json({ error: validation.error }, { status: 422, headers });
    const oldPath = ownAvatarPath(user.id, user.user_metadata?.capry_avatar_path);
    let path = oldPath;
    const file = form.get("avatar");
    if (form.get("removeAvatar") === "true") path = null;
    if (file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (file.type !== "image/jpeg" || !isJpeg(bytes)) return NextResponse.json({ error: "La foto no es válida. Usa JPG, PNG o WebP desde el selector." }, { status: 400, headers });
      uploaded = `${user.id}/${crypto.randomUUID()}.jpg`;
      const upload = await storage.upload(uploaded, bytes, { contentType: "image/jpeg", upsert: false, cacheControl: "600" });
      if (upload.error) throw upload.error;
      path = uploaded;
    }
    const result = await client.auth.updateUser({ data: { capry_nick: validation.nick, capry_avatar_path: path } });
    if (result.error || !result.data.user) throw result.error || new Error("Profile unavailable");
    // Commit the profile first. Failed uploads or saves keep the old photo intact.
    if (oldPath && oldPath !== path) await storage.remove([oldPath]).catch(() => null);
    return NextResponse.json(await readProfile(client, result.data.user), { headers });
  } catch {
    if (uploaded) {
      // Only remove a draft if it is not the avatar currently attached to this account.
      const latest = await client.auth.getUser().catch(() => null);
      if (latest && !latest.error && latest.data.user?.user_metadata?.capry_avatar_path !== uploaded) await storage.remove([uploaded]).catch(() => null);
    }
    return NextResponse.json({ error: "No pudimos confirmar el guardado de tu perfil. Vuelve a intentarlo." }, { status: 503, headers });
  }
}
