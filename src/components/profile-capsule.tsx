"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icon";

export function ProfileCapsule({ email, displayName, signOutControl }: { email?: string; displayName?: string; signOutControl?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const label = displayName?.trim().split(/\s+/)[0] || email?.split("@")[0];
  const name = label ? label.charAt(0).toUpperCase() + label.slice(1) : "Mi perfil";
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  return <div className={`profile-capsule${open ? " is-open" : ""}`} ref={root}>
    <div id={id} className="capsule-reveal" aria-hidden={!open} inert={!open}>
      <div className="capsule-reveal-inner"><div className="capsule-menu">
        <div className="capsule-identity"><span>{email ? "TU CUENTA" : "A TU PROPIO RITMO"}</span><strong>{email || "La noche, a tu manera."}</strong><p>{email ? "Tus guardados son privados." : "Entra para guardar y publicar fiestas."}</p></div>
        {email ? <><Link href="/guardados" onClick={() => setOpen(false)}><Icon name="bookmark" />Mis guardados</Link><Link href="/mis-eventos" onClick={() => setOpen(false)}><Icon name="calendar" />Mis eventos</Link><div className="capsule-signout">{signOutControl}</div></> : <><Link href="/acceder"><Icon name="user" />Iniciar sesión</Link><Link href="/acceder?modo=registro"><Icon name="plus" />Crear cuenta</Link></>}
      </div></div>
    </div>
    <button className="capsule-trigger" type="button" ref={button} onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls={id} aria-label={email ? `Abrir perfil de ${name}` : "Abrir opciones de cuenta"}>
      <span className="capsule-avatar" aria-hidden="true">{email ? name.slice(0, 1).toUpperCase() : <Icon name="user" />}</span>
      <span className="capsule-copy"><strong>{name}</strong><span>{email ? "Mi cuenta" : "Entrar a Capry"}</span></span><Icon name="chevron-down" className="capsule-chevron" />
    </button>
  </div>;
}
