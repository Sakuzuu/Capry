"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { SectionHeading } from "@/components/section-heading";
import { toMapLngLat } from "./coordinates";
import { applyCapryMapTheme } from "./map-theme";
import { eventName, eventSchedule, markerLevel, quitoCenter, type LiveEvent } from "./live-event";
import { EventCard } from "./event-card";
import { Icon } from "@/components/icon";
import { createEventMarker, updateEventMarker } from "./map-marker";
import { PublishDialog } from "./publish-dialog";
import { createViewportLoader, reconcileMarkers, sameEvents, viewportQuery } from "./map-updates";
import type { Coordinates } from "./coordinates";

const mapStyle = "https://tiles.openfreemap.org/styles/dark";
export function MapSection({ canPublish }: { canPublish: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerClassRef = useRef<typeof import("maplibre-gl").Marker | null>(null);
  const markersRef = useRef<Map<string, { event: LiveEvent; marker: Marker }>>(new Map());
  const selectedIdRef = useRef<string | null>(null);
  const reloadEventsRef = useRef<(() => void) | null>(null);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mapError, setMapError] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [eventsError, setEventsError] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const selectedEvent = events.find((event) => event.id === selectedId);

  useEffect(() => {
    if (!canPublish) return;
    const open = () => setPublishing(true);
    window.addEventListener("capry:publish", open);
    const url = new URL(window.location.href);
    if (url.searchParams.get("publicar") === "1") {
      setPublishing(true); url.searchParams.delete("publicar");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    return () => window.removeEventListener("capry:publish", open);
  }, [canPublish]);

  useEffect(() => {
    let disposed = false;
    let started = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let visibility: IntersectionObserver | undefined;
    let size: ResizeObserver | undefined;
    const markers = markersRef.current;
    const loader = createViewportLoader<LiveEvent[]>({
      async request(query, signal) {
        const response = await fetch(`/api/events?${query}`, { signal, cache: "no-store" });
        if (!response.ok) throw new Error("Events unavailable");
        return response.json();
      },
      commit(data) { setEvents(previous => sameEvents(previous, data) ? previous : data); },
      onError: setEventsError,
      onLoading: setLoading,
    });
    const loadEvents = (map?: MapLibreMap, force = false) => loader.load(viewportQuery(map?.getBounds()), force);
    async function mountMap() {
      const maplibre = await import("maplibre-gl");
      if (disposed || !containerRef.current) return;
      maplibre.setWorkerUrl("/maplibre-gl-worker.mjs");
      markerClassRef.current = maplibre.Marker;
      const map = new maplibre.Map({
        container: containerRef.current, style: mapStyle,
        center: toMapLngLat(quitoCenter), zoom: 12,
        // Bound the canvas work on Retina/high-DPI screens without changing size.
        pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
      });
      mapRef.current = map;
      setMapReady(true);
      map.scrollZoom.disable();
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      map.once("load", () => { setMapError(false); applyCapryMapTheme(map); void loadEvents(map); });
      map.on("moveend", () => { clearTimeout(timer); timer = setTimeout(() => void loadEvents(map), 250); });
      map.on("error", () => { if (!map.loaded()) setMapError(true); });
      if (typeof ResizeObserver !== "undefined") {
        size = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => { if (!disposed) map.resize(); });
        });
        size.observe(containerRef.current);
      }
    }
    // The public list remains usable even without WebGL or external map tiles.
    reloadEventsRef.current = () => { void loadEvents(mapRef.current ?? undefined, true); };
    void loadEvents();
    const startMap = () => {
      if (started || disposed) return;
      started = true;
      visibility?.disconnect();
      void mountMap().catch(() => { if (!disposed) setMapError(true); });
    };
    if (typeof IntersectionObserver !== "undefined" && containerRef.current) {
      visibility = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) startMap();
      });
      visibility.observe(containerRef.current);
    } else startMap();
    return () => {
      disposed = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      visibility?.disconnect();
      size?.disconnect();
      loader.dispose();
      reloadEventsRef.current = null;
      for (const { marker } of markers.values()) marker.remove();
      markers.clear();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const MarkerClass = markerClassRef.current;
    if (!map || !MarkerClass) return;
    reconcileMarkers(markersRef.current, events, {
      create(event) {
        const element = createEventMarker(event, event.id === selectedIdRef.current, () => setSelectedId(event.id));
        return new MarkerClass({ element, anchor: "center" }).setLngLat(toMapLngLat(event)).addTo(map);
      },
      update(marker, event, previous) {
        if (event.latitude !== previous.latitude || event.longitude !== previous.longitude) marker.setLngLat(toMapLngLat(event));
        updateEventMarker(marker.getElement(), event);
      },
      remove(marker) { marker.remove(); },
    });
  }, [events, mapReady]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    for (const [id, { marker }] of markersRef.current) {
      marker.getElement()?.classList.toggle("is-selected", id === selectedId);
      marker.getElement()?.setAttribute("aria-pressed", String(id === selectedId));
    }
  }, [selectedId, events, mapReady]);

  function selectEvent(event: LiveEvent) {
    setSelectedId(event.id);
    mapRef.current?.flyTo({ center: toMapLngLat(event), zoom: Math.max(mapRef.current.getZoom(), 13), duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600 });
  }

  function finishPublishing(id: string, point: Coordinates) {
    setPublishing(false);
    setSelectedId(id);
    mapRef.current?.jumpTo({ center: toMapLngLat(point), zoom: Math.max(mapRef.current.getZoom(), 13) });
    reloadEventsRef.current?.();
  }

  return (
    <section className="map-section" id="mapa" aria-labelledby="map-title">
      <SectionHeading eyebrow="Explora la ciudad" id="map-title" title="El mapa de las fiestas" />
      <p className="map-intro">Descubre fiestas visibles en Quito según la zona del mapa. Si encuentras una fiesta cercana, podrás confirmar si es la misma o publicar una distinta.</p>
      <div className="map-experience">
        <div className="map-panel">
          <div ref={containerRef} className="map-canvas" role="application" aria-label="Mapa de fiestas en Quito" />
          <div className="map-panel-label" aria-hidden="true">
            <span className="map-panel-label-icon"><Icon name="map" /></span>
            <span className="map-panel-label-copy"><strong>Quito, Ecuador</strong><span>Mapa colaborativo</span></span>
          </div>
          {mapError && <p className="map-error">El mapa no pudo cargarse. Puedes explorar los eventos desde la lista.</p>}
          {eventsError && <p className="map-error" role="status">No se pudieron cargar los eventos. <button className="map-retry" type="button" onClick={() => reloadEventsRef.current?.()}>Volver a intentar</button></p>}
          {selectedEvent ? <EventCard key={selectedEvent.id} initialEvent={selectedEvent} canInteract={canPublish} onClose={() => setSelectedId(null)} onUpdate={() => reloadEventsRef.current?.()} /> :
            <p className="map-hint">{loading ? "Buscando fiestas…" : eventsError ? "La lista no está disponible. Vuelve a intentarlo." : events.length ? "Selecciona una fiesta del mapa o la lista" : "Aún no hay fiestas visibles en esta zona"}</p>}
        </div>
        <aside className="map-list" aria-label="Lista de fiestas visibles">
          <div className="map-list-heading"><div><span>EN ESTA ZONA</span><h3>Explora las fiestas</h3></div><span className="map-list-count" aria-live="polite">{loading ? "Buscando…" : `${events.length} ${events.length === 1 ? "fiesta" : "fiestas"}`}</span></div>
          <div className="map-list-items">
            {loading && !events.length && <div className="map-list-loading" aria-hidden="true"><span /><span /></div>}
            {!loading && !events.length && (eventsError ? <div className="map-list-empty"><span className="map-list-empty-symbol" aria-hidden="true"><Icon name="map" /></span><strong>No pudimos cargar las fiestas.</strong><p>Vuelve a consultar la lista.</p><button className="map-retry" type="button" onClick={() => reloadEventsRef.current?.()}>Volver a intentar</button></div> : <div className="map-list-empty"><span className="map-list-empty-symbol" aria-hidden="true"><Icon name="map" /></span><strong>La pista está abierta.</strong><p>{mapError ? "No hay fiestas visibles en Quito por ahora." : "No hay fiestas visibles aquí por ahora. Mueve el mapa para explorar otra zona."}</p></div>)}
            {events.map((event) => (
              <button className={`map-list-item${event.id === selectedId ? " is-selected" : ""}`} type="button" key={event.id} onClick={() => selectEvent(event)} aria-pressed={event.id === selectedId}>
                <span className="map-list-cover" aria-hidden="true">
                  {/* Event covers may come from the project's public Storage bucket. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={event.cover_url || "/party-night-out.jpeg"} alt="" loading="lazy" decoding="async" onError={(image) => { image.currentTarget.onerror = null; image.currentTarget.src = "/party-night-out.jpeg"; }} />
                </span>
                <span className="map-list-item-copy">
                  <strong>{eventName(event)}</strong>
                  <span>{eventSchedule(event)}</span>
                  <span className="map-list-state"><i className={`map-list-dot level-${markerLevel(event)}`} aria-hidden="true" />{event.status === "planned" ? "Próximamente" : "En curso"}</span>
                </span>
                <Icon name="chevron-right" className="map-list-arrow" />
              </button>
            ))}
          </div>
          <div className="map-list-footer">
          <div className="map-legend" aria-label="Colores de los niveles"><span><i className="level-low" /> Bajo</span><span><i className="level-medium" /> Medio</span><span><i className="level-full" /> Full</span></div>
          <p className="map-list-note">El aforo se basa en reportes de las últimas dos horas.</p>
          </div>
        </aside>
      </div>
      {publishing && <PublishDialog onDone={finishPublishing} onClose={() => setPublishing(false)} />}
    </section>
  );
}
