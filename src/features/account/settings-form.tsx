"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { validateNick } from "@/lib/auth/profile-validation";

type Profile = { userId: string; nick: string; avatarUrl: string | null };
export function SettingsForm({ initial }: { initial: Profile }) {
  const router = useRouter();
  const [nick, setNick] = useState(initial.nick);
  const [avatar, setAvatar] = useState(initial.avatarUrl);
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const [file, setFile] = useState<Blob | null>(null), [remove, setRemove] = useState(false), [busy, setBusy] = useState(false), [preparing, setPreparing] = useState(false);
  const [message, setMessage] = useState(""), [error, setError] = useState("");
  const preview = useRef<string | null>(null), epoch = useRef(0);
  useEffect(() => () => { epoch.current++; if (preview.current) URL.revokeObjectURL(preview.current); }, []);
  async function choose(input: HTMLInputElement) {
    const source = input.files?.[0]; if (!source) return;
    input.value = ""; setError(""); setMessage("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(source.type) || source.size > 8 * 1024 * 1024) { setError("Elige una foto JPG, PNG o WebP de hasta 8 MB."); return; }
    const current = ++epoch.current; setPreparing(true);
    try {
      const image = await createImageBitmap(source, { imageOrientation: "from-image" });
      try {
        if (image.width < 16 || image.height < 16) throw new Error();
        const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 256;
        const context = canvas.getContext("2d"); if (!context) throw new Error();
        const edge = Math.min(image.width, image.height);
        context.fillStyle = "#251c30"; context.fillRect(0, 0, 256, 256);
        context.drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge, 0, 0, 256, 256);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error()), "image/jpeg", .85));
        if (epoch.current !== current) return;
        if (preview.current) URL.revokeObjectURL(preview.current);
        preview.current = URL.createObjectURL(blob); setAvatar(preview.current); setFile(blob); setRemove(false);
      } finally { image.close(); }
    } catch { if (epoch.current === current) setError("No pudimos leer esa foto. Prueba con otra imagen."); }
    finally { if (epoch.current === current) setPreparing(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (busy || preparing) return;
    const validation = validateNick(nick); if (validation.error) { setError(validation.error); return; }
    setBusy(true); setError(""); setMessage(""); const current = epoch.current;
    try {
      const form = new FormData(); form.set("nick", validation.nick); form.set("removeAvatar", String(remove)); if (file) form.set("avatar", file, "avatar.jpg");
      const response = await fetch("/api/profile", { method: "POST", body: form });
      const result = await response.json() as Profile & { error?: string };
      if (!response.ok) throw new Error(result.error || "No se pudo guardar tu perfil.");
      if (epoch.current !== current || result.userId !== initial.userId) return;
      setNick(result.nick); setAvatar(result.avatarUrl); setFile(null); setRemove(false);
      if (preview.current) { URL.revokeObjectURL(preview.current); preview.current = null; }
      window.dispatchEvent(new CustomEvent("capry:profile-updated", { detail: result }));
      setMessage("Tu perfil está actualizado."); router.refresh();
    } catch (cause) { if (epoch.current === current) setError(cause instanceof Error ? cause.message : "No se pudo guardar tu perfil."); }
    finally { if (epoch.current === current) setBusy(false); }
  }
  function removePhoto() {
    if (preview.current) URL.revokeObjectURL(preview.current);
    preview.current = null;
    setAvatar(null);
    setFile(null);
    setRemove(true);
    setError("");
    setMessage("");
  }

  const displayNick = nick.trim() || initial.nick;
  return (
    <form className="settings-form" onSubmit={event => void save(event)}>
      <header className="settings-identity">
        <div className="settings-art" aria-hidden="true" />
        <div className="settings-avatar">
          {avatar && avatar !== failedAvatar ? (
            <img src={avatar} alt="Tu foto de perfil" width={108} height={108} onError={() => setFailedAvatar(avatar)} />
          ) : (
            <span aria-hidden="true">{Array.from(displayNick)[0]?.toUpperCase() || <Icon name="user" />}</span>
          )}
        </div>
        <p className="settings-label">Mi perfil</p>
        <h1>{displayNick}</h1>
        <div className="settings-photo-actions">
          <label className="settings-photo-picker">
            <Icon name="upload" />
            {preparing ? "Preparando foto…" : avatar ? "Cambiar foto" : "Añadir foto"}
            <input
              aria-label={avatar ? "Cambiar foto de perfil" : "Añadir foto de perfil"}
              aria-describedby="profile-photo-help"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || preparing}
              onChange={event => void choose(event.currentTarget)}
            />
          </label>
          {avatar && <button className="settings-text-button" type="button" disabled={busy || preparing} onClick={removePhoto}>Quitar foto</button>}
        </div>
        <small id="profile-photo-help">JPG, PNG o WebP · Hasta 8 MB</small>
      </header>
      <section className="settings-editor" aria-labelledby="profile-editor-title">
        <h2 id="profile-editor-title">Editar perfil</h2>
        <div className="settings-nick">
          <div className="settings-field-heading">
            <label htmlFor="profile-nick">Nombre de perfil</label>
            <span aria-hidden="true">{nick.length}/24</span>
          </div>
          <input
            id="profile-nick"
            name="nick"
            value={nick}
            onChange={event => { setNick(event.target.value); setMessage(""); setError(""); }}
            minLength={2}
            maxLength={24}
            required
            disabled={busy}
            aria-describedby="profile-nick-help"
            autoComplete="nickname"
          />
          <p id="profile-nick-help">Este nombre aparece en tu cápsula de perfil.</p>
        </div>
        <div className="settings-save-row">
          {error && <p className="settings-error" role="alert">{error}</p>}
          {message && <p className="settings-success" role="status"><Icon name="check" />{message}</p>}
          <button className="sidebar-publish" type="submit" disabled={busy || preparing}>
            {busy ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </section>
    </form>
  );
}
