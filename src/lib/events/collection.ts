import type { createClient } from "@/lib/supabase/server";
import { toPublicEvent } from "./public-event";
import { withEventDesigns } from "./designs";
import { collectionPageSize, type CollectionKind, type CollectionCursor, type CollectionPageData } from "./collection-pagination";
type Client = Awaited<ReturnType<typeof createClient>>;
type Row = Parameters<typeof toPublicEvent>[0] & { cursor_at: string };

export async function readCollection(client: Client, kind: CollectionKind, cursor: CollectionCursor | null = null): Promise<CollectionPageData> {
  const result = await client.rpc("collection_event_page", {
    p_kind: kind, p_before_at: cursor?.at ?? null, p_before_id: cursor?.id ?? null,
    p_limit: collectionPageSize + 1,
  });
  if (result.error) throw result.error;
  const rows = (result.data ?? []) as Row[];
  const page = rows.slice(0, collectionPageSize), last = page.at(-1);
  const events = await withEventDesigns(client, page.map(({ cursor_at: _cursor, ...row }) => toPublicEvent(row)));
  return { events, nextCursor: rows.length > collectionPageSize && last ? `${last.cursor_at}~${last.id}` : null };
}
