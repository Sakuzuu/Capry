"use client";

import Link from "next/link";
import type { ReactNode, MouseEvent } from "react";
import { Icon } from "./icon";
import { ProfileCapsule } from "./profile-capsule";

export type SidebarDestination = "explore" | "saved" | "mine";
export function Sidebar({ email, displayName, active = "explore", signOutControl }: { email?: string; displayName?: string; active?: SidebarDestination; signOutControl?: ReactNode }) {
  const publishHref = email ? "/?publicar=1#mapa" : "/acceder?next=%2F%3Fpublicar%3D1%23mapa";
  function publish(event: MouseEvent<HTMLAnchorElement>) {
    if (email && window.location.pathname === "/" && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      event.preventDefault(); window.dispatchEvent(new Event("capry:publish"));
      document.getElementById("mapa")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
  }
  const brand = <><span className="brand-mark" aria-hidden="true">C</span><span>capry<span className="brand-dot">.</span></span></>;
  return <>
    <a className="capry-skip" href="#capry-content">Ir al contenido</a>
    <aside className="capry-sidebar" aria-label="Tu espacio en Capry">
      <Link className="brand sidebar-brand" href="/" aria-label="Capry, ir al inicio">{brand}</Link>
      <div className="sidebar-navigation"><span className="sidebar-kicker">DESCUBRE TU NOCHE</span>
        <nav className="sidebar-links" aria-label="Navegación principal">
          <Link href="/#mapa" aria-current={active === "explore" ? "page" : undefined}><Icon name="map" /><span>Explorar</span></Link>
          <Link href="/guardados" aria-current={active === "saved" ? "page" : undefined}><Icon name="bookmark" /><span>Guardados</span></Link>
          <Link href="/mis-eventos" aria-current={active === "mine" ? "page" : undefined}><Icon name="calendar" /><span>Mis eventos</span></Link>
        </nav>
        <Link className="sidebar-publish" href={publishHref} onClick={publish}><Icon name="plus" /><span>Publicar evento</span></Link>
      </div>
      <div className="sidebar-bottom"><p className="sidebar-city"><Icon name="pin" /><span>Quito, Ecuador</span></p></div>
    </aside>
    <div className="capry-desktop-account"><ProfileCapsule email={email} displayName={displayName} signOutControl={signOutControl} /></div>
    <header className="capry-mobile-header"><Link className="mobile-capry-mark" href="/" aria-label="Capry, ir al inicio"><span className="brand-mark" aria-hidden="true">C</span></Link><Link className="sidebar-publish" href={publishHref} onClick={publish}><Icon name="plus" />Publicar</Link><div className="mobile-account"><ProfileCapsule email={email} displayName={displayName} signOutControl={signOutControl} /></div></header>
  </>;
}
