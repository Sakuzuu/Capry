import { Sidebar, type SidebarDestination } from "./sidebar";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/auth/profile";

export async function SiteHeader({ user, active, profile: preparedProfile }: { user?: User | null; active?: SidebarDestination; profile?: Awaited<ReturnType<typeof readProfile>> }) {
  const profile = user ? preparedProfile?.userId === user.id ? preparedProfile : await readProfile(await createClient(), user) : null;
  return (
    <Sidebar email={user?.email} nick={profile?.nick} avatarUrl={profile?.avatarUrl} accountId={user?.id} active={active} />
  );
}
