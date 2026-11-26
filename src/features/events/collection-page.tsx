import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Icon } from "@/components/icon";
import { createClient } from "@/lib/supabase/server";
import { readCollection } from "@/lib/events/collection";
import { readProfile } from "@/lib/auth/profile";
import { eventName, eventSchedule, type LiveEvent } from "@/features/map/live-event";

export async function CollectionPage({ kind }: { kind: "saved" | "mine" }) {
  const client = await createClient(), auth = await client.auth.getUser();
  const user = !auth.error && auth.data.user && !auth.data.user.is_anonymous ? auth.data.user : null;
  const saved = kind === "saved", path = saved ? "/guardados" : "/mis-eventos";
  if (!user) redirect(`/acceder?next=${encodeURIComponent(path)}`);
  const profilePromise = readProfile(client, user);
  let events: LiveEvent[] = [], failed = false;
  try { events = await readCollection(client, user.id, kind); } catch { failed = true; }
  const profile = await profilePromise;
  return <div className="site-shell"><SiteHeader user={user} profile={profile} active={saved ? "saved" : "mine"} />
    <main id="capry-content" className="collection-main" tabIndex={-1}>
      <div className="collection-heading"><div><p className="eyebrow">TU NOCHE, A TU MANERA</p><h1>{saved ? "Lo que te llama." : "Tus eventos."}</h1><p>{saved ? "Guarda las fiestas que te interesan y vuelve cuando quieras. Solo tú puedes ver esta lista." : "Las fiestas que publicaste, con sus fichas, enlaces y reportes actualizados."}</p></div>{!saved && <Link className="sidebar-publish" href="/?publicar=1#mapa"><Icon name="plus" />Publicar evento</Link>}</div>
      {failed ? <div className="collection-empty" role="alert"><Icon name="calendar" /><h2>No pudimos cargar tu lista.</h2><p>Tus datos siguen guardados. Vuelve a intentarlo.</p><a href={path} className="collection-action">Volver a cargar</a></div> : events.length ? <><p className="collection-count">{events.length} {events.length === 1 ? "fiesta" : "fiestas"}{events.length === 50 ? " · Las 50 más recientes" : ""}</p><div className="collection-grid">{events.map(event => <Link className="collection-card" key={event.id} href={`/evento/${event.id}`}>
        <div className="collection-cover">{/* Public event covers retain their existing source. */}{/* eslint-disable-next-line @next/next/no-img-element */}<img src={event.cover_url || "/party-night-out.jpeg"} alt="" loading="lazy" /><span>{event.status === "planned" ? "Próximamente" : event.status === "active" ? "En curso" : "Finalizado"}</span></div><div className="collection-card-copy"><h2>{eventName(event)}</h2><p><Icon name="clock" />{eventSchedule(event)}</p><span>Ver ficha</span></div>
      </Link>)}</div></> : <div className="collection-empty"><Icon name={saved ? "bookmark" : "calendar"} /><h2>{saved ? "Una noche para recordar empieza con un guardado." : "Tu primera fiesta empieza aquí."}</h2><p>{saved ? "Abre una fiesta en el mapa y pulsa «Guardar fiesta». La encontrarás aquí, también desde otro dispositivo." : "Publica un evento y vuelve aquí para consultar su ficha y compartirlo."}</p><Link className="collection-action" href={saved ? "/#mapa" : "/?publicar=1#mapa"}>{saved ? "Explorar fiestas" : "Publicar mi primer evento"}</Link></div>}
    </main><SiteFooter /></div>;
}
