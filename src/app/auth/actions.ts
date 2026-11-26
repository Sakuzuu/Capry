"use server";

import { safeReturnTo } from "@/lib/auth/return-to";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function credentials(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string") return null;
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || normalizedEmail.length > 254 || password.length < 8 || password.length > 128) {
    return null;
  }
  return { email: normalizedEmail, password };
}

export async function signIn(formData: FormData) {
  const input = credentials(formData);
  const next = safeReturnTo(formData.get("next"));
  if (!input) redirect(`/acceder?error=datos&next=${encodeURIComponent(next)}`);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input);
  if (error) redirect(`/acceder?error=acceso&next=${encodeURIComponent(next)}`);
  redirect(next);
}

export async function signUp(formData: FormData) {
  const input = credentials(formData);
  const next = safeReturnTo(formData.get("next"));
  if (!input) redirect(`/acceder?modo=registro&error=datos&next=${encodeURIComponent(next)}`);

  const supabase = await createClient();
  const appUrl = process.env.APP_URL;
  const { data, error } = await supabase.auth.signUp({
    ...input,
    options: appUrl ? { emailRedirectTo: new URL("/auth/callback", appUrl).toString() } : undefined,
  });
  if (error) redirect(`/acceder?modo=registro&error=registro&next=${encodeURIComponent(next)}`);
  if (data.session) redirect(next);
  redirect("/acceder?mensaje=correo");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
