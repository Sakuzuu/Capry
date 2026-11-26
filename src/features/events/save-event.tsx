"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";

export function SaveEvent({ id, canSave }: { id: string; canSave: boolean }) {
  const [saved, setSaved] = useState(false), [loading, setLoading] = useState(canSave), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    if (!canSave) return;
    const controller = new AbortController();
    void fetch(`/api/events/${id}/saved`, { cache: "no-store", signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json() as { saved?: boolean };
      if (typeof data.saved !== "boolean") throw new Error();
      setSaved(data.saved); setLoading(false);
    }).catch(() => { if (!controller.signal.aborted) { setError("No se pudieron cargar tus guardados. Recarga para reintentar."); setLoading(true); } });
    return () => controller.abort();
  }, [id, canSave]);
  async function toggle() {
    if (busy || loading) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/events/${id}/saved`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ saved: !saved }) });
      const data = await response.json() as { saved?: boolean; error?: string };
      if (!response.ok) throw new Error(data.error || "No se pudo guardar la fiesta.");
      if (typeof data.saved !== "boolean") throw new Error("No se pudo confirmar el cambio.");
      setSaved(data.saved);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo guardar la fiesta."); }
    finally { setBusy(false); }
  }
  return <div className="save-event-control">{canSave ? <button type="button" className="save-event-button" aria-pressed={saved} disabled={busy || loading} onClick={() => void toggle()}><Icon name="bookmark" />{loading ? "Cargando…" : busy ? "Guardando…" : saved ? "Guardado · quitar" : "Guardar fiesta"}</button> : <Link className="save-event-button" href={`/acceder?next=${encodeURIComponent(`/evento/${id}`)}`}><Icon name="bookmark" />Guardar fiesta</Link>}{error && <p role="alert">{error}</p>}</div>;
}
