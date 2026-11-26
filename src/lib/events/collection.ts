import type { createClient } from "@/lib/supabase/server";
import type { LiveEvent } from "@/features/map/live-event";
import { toPublicEvent } from "./public-event";
import { withEventDesigns } from "./designs";
type Client = Awaited<ReturnType<typeof createClient>>;
export async function readCollection(client: Client, userId: string, kind: "saved" | "mine"): Promise<LiveEvent[]> {
  const result = kind === "saved"
    ? await client.from("saved_events").select("event_id").eq("user_id", userId).order("created_at", { ascending: false }).limit(50)
    : await client.rpc("my_event_ids");
  if (result.error) throw result.error;
  const rows = (result.data ?? []) as { id?: string; event_id?: string }[];
  const ids = rows.map(row => row.event_id ?? row.id).filter((id): id is string => typeof id === "string");
  const events: LiveEvent[] = [];
  // Bounded concurrency and the same verified public aggregates as the event page.
  for (let index = 0; index < ids.length; index += 5) {
    const batch = await Promise.all(ids.slice(index, index + 5).map(id => client.rpc("event_details", { p_event_id: id })));
    for (const details of batch) {
      if (details.error) throw details.error;
      if (details.data?.[0]) events.push(toPublicEvent(details.data[0]));
    }
  }
  return withEventDesigns(client, events);
}
