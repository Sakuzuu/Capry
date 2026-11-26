import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/auth/profile";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SettingsForm } from "@/features/account/settings-form";
export const dynamic = "force-dynamic";
export default async function SettingsPage() {
  const client = await createClient(), auth = await client.auth.getUser(), user = auth.data.user;
  if (auth.error || !user || user.is_anonymous) redirect("/acceder?next=%2Fconfiguracion");
  const profile = await readProfile(client, user);
  return <div className="site-shell"><SiteHeader user={user} active="settings" profile={profile} /><main id="capry-content" className="settings-main" tabIndex={-1}><p className="eyebrow">TU ESPACIO EN CAPRY</p><h1>A tu manera.</h1><p className="settings-intro">Dale tu estilo a tu cuenta. Tu nick y tu foto se guardan para cuando vuelvas.</p><section className="settings-card" aria-labelledby="settings-title"><h2 id="settings-title">Configuración del perfil</h2><SettingsForm initial={profile} /></section></main><SiteFooter /></div>;
}
