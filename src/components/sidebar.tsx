"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useState, type ReactNode, type MouseEvent } from "react";
import { Icon } from "./icon";
import { ProfileCapsule } from "./profile-capsule";

function NavigationHint() {
  const { pending } = useLinkStatus();
  return <span className={`nav-progress${pending ? " is-pending" : ""}`} aria-hidden="true" />;
}

export type SidebarDestination = "home" | "saved" | "mine" | "settings";
export function Sidebar({ email, nick, avatarUrl, accountId, active = "home", signOutControl }: { email?: string; nick?: string; avatarUrl?: string | null; accountId?: string; active?: SidebarDestination; signOutControl?: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try { setHidden(localStorage.getItem("capry:sidebar-hidden") === "1"); } catch { /* optional preference */ }
  }, []);
  useEffect(() => {
    document.documentElement.dataset.caprySidebar = hidden ? "hidden" : "visible";
  }, [hidden]);
  function toggle() {
    const next = !hidden; setHidden(next);
    try { localStorage.setItem("capry:sidebar-hidden", next ? "1" : "0"); } catch { /* navigation still works */ }
  }
  const profile = <ProfileCapsule email={email} nick={nick} avatarUrl={avatarUrl} accountId={accountId} settingsActive={active === "settings"} signOutControl={signOutControl} />;
  const toggleLabel = hidden ? "Mostrar barra de navegación" : "Ocultar barra de navegación";
  const publishHref = email ? "/?publicar=1#mapa" : "/acceder?next=%2F%3Fpublicar%3D1%23mapa";
  function publish(event: MouseEvent<HTMLAnchorElement>) {
    if (email && window.location.pathname === "/" && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault(); window.dispatchEvent(new Event("capry:publish"));
      document.getElementById("mapa")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  function home(event: MouseEvent<HTMLAnchorElement>) {
    if (window.location.pathname === "/" && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      window.history.replaceState(window.history.state, "", "/");
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  const brand = <><span className="brand-mark" aria-hidden="true">C</span><span>capry<span className="brand-dot">.</span></span></>;
  return <>
    <a className="capry-skip" href="#capry-content">Ir al contenido</a>
    <button className="capry-sidebar-toggle" type="button" onClick={toggle} aria-expanded={!hidden} aria-controls="caprySidebar" aria-label={toggleLabel} title={toggleLabel}><Icon name="panel" /></button>
    <aside id="caprySidebar" className="capry-sidebar" aria-label="Tu espacio en Capry" aria-hidden={hidden} inert={hidden}>
      <Link className="brand sidebar-brand" href="/" aria-label="Capry, ir al inicio">{brand}</Link>
      <div className="sidebar-navigation"><span className="sidebar-kicker">DESCUBRE TU NOCHE</span>
        <nav className="sidebar-links" aria-label="Navegación principal">
          <Link href="/" scroll onClick={home} aria-current={active === "home" ? "page" : undefined}><Icon name="home" /><span>Inicio</span><NavigationHint /></Link>
          <Link href="/guardados" prefetch={false} aria-current={active === "saved" ? "page" : undefined}><Icon name="bookmark" /><span>Guardados</span><NavigationHint /></Link>
          <Link href="/mis-eventos" prefetch={false} aria-current={active === "mine" ? "page" : undefined}><Icon name="calendar" /><span>Mis eventos</span><NavigationHint /></Link>
        </nav>
        <Link className="sidebar-publish" href={publishHref} onClick={publish}><Icon name="plus" /><span>Publicar evento</span></Link>
      </div>
      <div className="sidebar-bottom"><p className="sidebar-city"><Icon name="pin" /><span>Quito, Ecuador</span></p></div>
    </aside>
    <div className="capry-desktop-account">{profile}</div>
    <header className="capry-mobile-header"><button className="capry-mobile-toggle" type="button" onClick={toggle} aria-expanded={!hidden} aria-controls="caprySidebar" aria-label={toggleLabel}><Icon name="panel" /></button><Link className="sidebar-publish" href={publishHref} onClick={publish}><Icon name="plus" />Publicar</Link><div className="mobile-account">{profile}</div></header>
  </>;
}
