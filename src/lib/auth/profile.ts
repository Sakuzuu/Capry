import type { User } from "@supabase/supabase-js";
import type { createClient } from "@/lib/supabase/server";
import { avatarBucket, ownAvatarPath, validateNick } from "./profile-validation";
type Client = Awaited<ReturnType<typeof createClient>>;
export async function readProfile(client: Client, user: User) {
  const metadata = user.user_metadata || {};
  const candidate = validateNick(metadata.capry_nick);
  const nick = !candidate.error ? candidate.nick : (typeof metadata.full_name === "string" ? metadata.full_name.trim().split(/\s+/)[0] : user.email?.split("@")[0])?.slice(0, 24) || "Mi perfil";
  const path = ownAvatarPath(user.id, metadata.capry_avatar_path);
  let avatarUrl: string | null = null;
  if (path) {
    try {
      const result = await client.storage.from(avatarBucket).createSignedUrl(path, 1800);
      if (!result.error) avatarUrl = result.data?.signedUrl || null;
    } catch { /* The initial remains available if the photo service is unavailable. */ }
  }
  return { userId: user.id, nick, avatarUrl };
}
