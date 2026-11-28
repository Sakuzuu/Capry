"use client";

import { useEffect, useState } from "react";
import { Icon } from "./icon";

type ProfileAvatarProps = { accountId?: string; nick?: string; avatarUrl?: string | null };
type ProfileUpdate = { userId: string; nick: string; avatarUrl: string | null };

export function ProfileAvatar({ accountId, nick, avatarUrl }: ProfileAvatarProps) {
  const [profile, setProfile] = useState({ nick, avatarUrl });
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => setProfile({ nick, avatarUrl }), [accountId, nick, avatarUrl]);
  useEffect(() => {
    if (!accountId) return;
    function update(event: Event) {
      const data = (event as CustomEvent<ProfileUpdate>).detail;
      if (data?.userId === accountId) setProfile({ nick: data.nick, avatarUrl: data.avatarUrl });
    }
    window.addEventListener("capry:profile-updated", update);
    return () => window.removeEventListener("capry:profile-updated", update);
  }, [accountId]);

  const photo = profile.avatarUrl;
  const initial = Array.from(profile.nick?.trim() ?? "")[0]?.toUpperCase();
  return (
    <span className="sidebar-avatar" aria-hidden="true">
      {photo && photo !== failedUrl ? (
        // Signed profile photos are already resized on upload.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} width={26} height={26} alt="" decoding="async" onError={() => setFailedUrl(photo)} />
      ) : initial || <Icon name="user" />}
    </span>
  );
}
