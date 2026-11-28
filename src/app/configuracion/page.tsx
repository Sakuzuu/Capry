import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/auth/profile";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SettingsForm } from "@/features/account/settings-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi perfil | Capry" };

export default async function SettingsPage() {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user || user.is_anonymous) redirect("/acceder?next=%2Fconfiguracion");

  const profile = await readProfile(client, user);
  return (
    <div className="site-shell">
      <SiteHeader user={user} active="settings" profile={profile} />
      <main id="capry-content" className="settings-main" tabIndex={-1}>
        <div className="settings-panel">
          <SettingsForm key={user.id} initial={profile} />
          <form className="settings-signout" action={signOut}>
            <button className="settings-text-button" type="submit">Cerrar sesión</button>
          </form>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
