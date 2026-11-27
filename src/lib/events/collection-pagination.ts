import type { LiveEvent } from "@/features/map/live-event";

export const collectionPageSize = 12;
export type CollectionKind = "mine" | "saved";
export type CollectionCursor = { at: string; id: string };
export type CollectionPageData = { events: LiveEvent[]; nextCursor: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;

export function parseCollectionCursor(value: string | null): CollectionCursor | null {
  if (value === null) return null;
  if (value.length > 100) throw new Error("Cursor inválido.");
  const parts = value.split("~");
  if (parts.length !== 2 || !timestamp.test(parts[0]) || !Number.isFinite(Date.parse(parts[0])) || !uuid.test(parts[1])) throw new Error("Cursor inválido.");
  return { at: parts[0], id: parts[1] };
}

export function appendCollectionPage(current: LiveEvent[], next: LiveEvent[]) {
  const existing = new Set(current.map(event => event.id));
  return [...current, ...next.filter(event => {
    if (existing.has(event.id)) return false;
    existing.add(event.id); return true;
  })];
}
