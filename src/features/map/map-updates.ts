import { eventName, markerLevel, type LiveEvent } from "./live-event";

// Reuse marker objects and their DOM. Only visual or position changes need a write.
export function reconcileMarkers<T>(current: Map<string, { event: LiveEvent; marker: T }>, events: LiveEvent[], operations: {
  create: (event: LiveEvent) => T;
  update: (marker: T, event: LiveEvent, previous: LiveEvent) => void;
  remove: (marker: T) => void;
}) {
  const ids = new Set(events.map(event => event.id));
  for (const [id, entry] of current) {
    if (!ids.has(id)) { operations.remove(entry.marker); current.delete(id); }
  }
  for (const event of events) {
    const entry = current.get(event.id);
    if (!entry) current.set(event.id, { event, marker: operations.create(event) });
    else {
      const previous = entry.event;
      if (previous.latitude !== event.latitude || previous.longitude !== event.longitude ||
          eventName(previous) !== eventName(event) || markerLevel(previous) !== markerLevel(event)) {
        operations.update(entry.marker, event, previous);
      }
      entry.event = event;
    }
  }
}

export function sameEvents(previous: LiveEvent[], next: LiveEvent[]) {
  return previous.length === next.length && previous.every((event, index) => {
    const other = next[index];
    const keys = Object.keys(event) as (keyof LiveEvent)[];
    return keys.length === Object.keys(other).length && keys.every(key => event[key] === other[key]);
  });
}

type Bounds = { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number };
export function viewportQuery(bounds?: Bounds) {
  // Round outwards (~11 m) so tiny camera/resize differences don't repeat a query
  // and events on the visible edge remain included.
  const down = (value: number) => Math.floor(value * 10000) / 10000;
  const up = (value: number) => Math.ceil(value * 10000) / 10000;
  return new URLSearchParams({
    west: String(down(bounds?.getWest() ?? -78.65)), south: String(down(bounds?.getSouth() ?? -0.45)),
    east: String(up(bounds?.getEast() ?? -78.3)), north: String(up(bounds?.getNorth() ?? 0.05)),
  }).toString();
}

export function createViewportLoader<T>({ request, commit, onError, onLoading, now = Date.now }: {
  request: (key: string, signal: AbortSignal) => Promise<T>;
  commit: (data: T) => void;
  onError: (failed: boolean) => void;
  onLoading: (loading: boolean) => void;
  now?: () => number;
}) {
  let disposed = false;
  let active: { key: string; controller: AbortController } | null = null;
  let lastSuccess: { key: string; at: number } | null = null;
  return {
    async load(key: string, force = false) {
      if (disposed || (!force && active?.key === key)) return;
      active?.controller.abort();
      active = null;
      if (!force && lastSuccess?.key === key && now() - lastSuccess.at < 5000) {
        onError(false);
        onLoading(false);
        return;
      }
      const current = { key, controller: new AbortController() };
      active = current;
      onLoading(true);
      try {
        const data = await request(key, current.controller.signal);
        if (!disposed && active === current && !current.controller.signal.aborted) {
          commit(data);
          lastSuccess = { key, at: now() };
          onError(false);
        }
      } catch {
        if (!disposed && active === current && !current.controller.signal.aborted) onError(true);
      } finally {
        if (!disposed && active === current) { active = null; onLoading(false); }
      }
    },
    dispose() { disposed = true; active?.controller.abort(); active = null; },
  };
}
