"use client";

import Link, { useLinkStatus } from "next/link";
import { type ReactNode, type MouseEvent } from "react";
import { Icon } from "./icon";
import { ProfileCapsule } from "./profile-capsule";

function NavigationHint() {
  const { pending } = useLinkStatus();
  return <span className={`nav-progress${pending ? " is-pending" : ""}`} aria-hidden="true" />;
}

export type SidebarDestination = "home" | "saved" | "mine" | "settings";
export function Sidebar({ email, nick, avatarUrl, accountId, active = "home", signOutControl }: { email?: string; nick?: string; avatarUrl?: string | null; accountId?: string; active?: SidebarDestination; signOutControl?: ReactNode }) {
  const profile = <ProfileCapsule email={email} nick={nick} avatarUrl={avatarUrl} accountId={accountId} settingsActive={active === "settings"} signOutControl={signOutControl} />;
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
  const brandMark = <span className="brand-mark" aria-hidden="true">C</span>;
  return <>
    <a className="capry-skip" href="#capry-content">Ir al contenido</a>
    <aside className="capry-sidebar" aria-label="Tu espacio en Capry">
      <Link className="brand sidebar-brand" href="/" onClick={home} aria-label="Capry, ir al inicio">
        {brandMark}<span className="rail-label">capry<span className="brand-dot">.</span></span>
      </Link>
      <div className="sidebar-navigation">
        <nav className="sidebar-links" aria-label="Navegación principal">
          <Link href="/" scroll onClick={home} aria-current={active === "home" ? "page" : undefined}>
            <Icon name="home" /><span className="rail-label">Inicio</span><NavigationHint />
          </Link>
          <Link href="/guardados" prefetch={false} aria-current={active === "saved" ? "page" : undefined}>
            <Icon name="bookmark" /><span className="rail-label">Guardados</span><NavigationHint />
          </Link>
          <Link href="/mis-eventos" prefetch={false} aria-current={active === "mine" ? "page" : undefined}>
            <Icon name="calendar" /><span className="rail-label">Mis eventos</span><NavigationHint />
          </Link>
          <Link href="/configuracion" prefetch={false} aria-current={active === "settings" ? "page" : undefined}>
            <Icon name="user" /><span className="rail-label">Perfil</span><NavigationHint />
          </Link>
        </nav>
        <Link className="sidebar-publish" href={publishHref} onClick={publish}>
          <Icon name="plus" /><span className="rail-label">Publicar evento</span>
        </Link>
      </div>
      <div className="sidebar-bottom">
        <p className="sidebar-city"><Icon name="pin" /><span className="rail-label">Quito, Ecuador</span></p>
      </div>
    </aside>
    <div className="capry-desktop-account">{profile}</div>
    <header className="capry-mobile-header">
      <Link className="mobile-capry-mark" href="/" onClick={home} aria-label="Capry, ir al inicio">{brandMark}</Link>
      <Link className="sidebar-publish" href={publishHref} onClick={publish}><Icon name="plus" />Publicar</Link>
      <div className="mobile-account">{profile}</div>
    </header>
  </>;
}
