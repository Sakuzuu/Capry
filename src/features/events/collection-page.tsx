import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Icon } from "@/components/icon";
import { createClient } from "@/lib/supabase/server";
import { CollectionList } from "./collection-list";
import { readProfile } from "@/lib/auth/profile";

export async function CollectionPage({ kind }: { kind: "saved" | "mine" }) {
  const client = await createClient(), auth = await client.auth.getUser();
  const user = !auth.error && auth.data.user && !auth.data.user.is_anonymous ? auth.data.user : null;
  const saved = kind === "saved", path = saved ? "/guardados" : "/mis-eventos";
  if (!user) redirect(`/acceder?next=${encodeURIComponent(path)}`);
  const profile = await readProfile(client, user);
  return <div className="site-shell"><SiteHeader user={user} profile={profile} active={saved ? "saved" : "mine"} />
    <main id="capry-content" className="collection-main" tabIndex={-1}>
      <div className="collection-heading"><div><p className="eyebrow">TU NOCHE, A TU MANERA</p><h1>{saved ? "Lo que te llama." : "Tus eventos."}</h1><p>{saved ? "Guarda las fiestas que te interesan y vuelve cuando quieras. Solo tú puedes ver esta lista." : "Las fiestas que publicaste, con sus fichas, enlaces y reportes actualizados."}</p></div>{!saved && <Link className="sidebar-publish" href="/?publicar=1#mapa"><Icon name="plus" />Publicar evento</Link>}</div>
      <CollectionList key={`${kind}:${user.id}`} kind={kind} />
    </main><SiteFooter /></div>;
}
