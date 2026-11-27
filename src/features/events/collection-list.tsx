"use client";

import Link from "next/link";
import { memo, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { eventName, eventSchedule, type LiveEvent } from "@/features/map/live-event";
import { appendCollectionPage, collectionPageSize, type CollectionKind, type CollectionPageData } from "@/lib/events/collection-pagination";

// Existing card objects keep their identity when another page arrives.
const CollectionCard = memo(function CollectionCard({ event }: { event: LiveEvent }) {
  return <Link className="collection-card" href={`/evento/${event.id}`} prefetch={false}>
      <div className="collection-cover">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={event.cover_url || "/party-night-out.jpeg"} alt="" loading="lazy" decoding="async" width={480} height={360} onError={e => { if (e.currentTarget.getAttribute("src") !== "/party-night-out.jpeg") e.currentTarget.src = "/party-night-out.jpeg"; }} /><span>{event.status === "planned" ? "Próximamente" : event.status === "active" ? "En curso" : "Finalizado"}</span></div><div className="collection-card-copy"><h2>{eventName(event)}</h2><p><Icon name="clock" />{eventSchedule(event)}</p><span>Ver ficha</span></div>
    </Link>;
});

const empty: CollectionPageData = { events: [], nextCursor: null };
export function CollectionList({ kind }: { kind: CollectionKind }) {
  const [page, setPage] = useState(empty);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const request = useRef<AbortController | null>(null);
  const saved = kind === "saved", path = saved ? "/guardados" : "/mis-eventos";

  async function load(cursor: string | null) {
    if (request.current) return;
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setError(""); setExpired(false);
    try {
      const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
      const response = await fetch(`/api/collections/${kind}${query}`, { signal: controller.signal, cache: "no-store" });
      const result = await response.json() as CollectionPageData & { error?: string };
      if (controller.signal.aborted) return;
      if (response.status === 401) setExpired(true);
      if (!response.ok) throw new Error(result.error || "No se pudieron cargar las fiestas.");
      const next = result as CollectionPageData;
      setPage(previous => ({ events: cursor ? appendCollectionPage(previous.events, next.events) : next.events, nextCursor: next.nextCursor }));
      setLoaded(true);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "No se pudo conectar. Vuelve a intentarlo.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
  }
  useEffect(() => {
    setPage(empty); setLoaded(false);
    void load(null);
    return () => { request.current?.abort(); request.current = null; };
    // A new account or collection receives a fresh component key from the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  return <section className="collection-results" aria-label={saved ? "Tus fiestas guardadas" : "Tus fiestas publicadas"} aria-busy={loading}>
    {!loaded && loading && <><p className="collection-count" role="status">Cargando tus fiestas…</p><div className="collection-grid collection-skeletons" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <div className="collection-skeleton" key={i}><span /><i /><i /></div>)}</div></>}
    {page.events.length > 0 && <><p className="collection-count" role="status">{page.events.length} {page.events.length === 1 ? "fiesta" : "fiestas"}{page.nextCursor ? " · Hay más por descubrir" : ""}</p><div className="collection-grid">{page.events.map(event => <CollectionCard key={event.id} event={event} />)}</div></>}
    {error && <div className="collection-load-error" role="alert"><p>{error}</p>{expired ? <Link className="collection-action" href={`/acceder?next=${encodeURIComponent(path)}`}>Iniciar sesión</Link> : <button className="collection-action" type="button" disabled={loading} onClick={() => void load(page.nextCursor)}>Volver a intentar</button>}</div>}
    {!error && page.nextCursor && <div className="collection-more"><button className="collection-action" type="button" disabled={loading} onClick={() => void load(page.nextCursor)}>{loading ? "Cargando más fiestas…" : `Cargar ${collectionPageSize} más`}</button><p>Las siguientes fichas se cargarán cuando las pidas.</p></div>}
    {loaded && !page.events.length && <div className="collection-empty"><Icon name={saved ? "bookmark" : "calendar"} /><h2>{saved ? "Una noche para recordar empieza con un guardado." : "Tu primera fiesta empieza aquí."}</h2><p>{saved ? "Abre una fiesta en el mapa y pulsa «Guardar fiesta». La encontrarás aquí, también desde otro dispositivo." : "Publica un evento y vuelve aquí para consultar su ficha y compartirlo."}</p><Link className="collection-action" href={saved ? "/#mapa" : "/?publicar=1#mapa"}>{saved ? "Explorar fiestas" : "Publicar mi primer evento"}</Link></div>}
  </section>;
}
