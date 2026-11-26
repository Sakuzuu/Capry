export const avatarBucket = "capry-avatars";
export const avatarLimit = 512 * 1024;
export function validateNick(value: unknown): { nick: string; error?: string } {
  const nick = typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/g, " ") : "";
  if (nick.length < 2 || nick.length > 24 || !/^[\p{L}\p{N}_.-]+(?: [\p{L}\p{N}_.-]+)*$/u.test(nick)) {
    return { nick, error: "Usa un nick de 2 a 24 caracteres: letras, números, espacios, punto, guion o guion bajo." };
  }
  return { nick };
}
export function ownAvatarPath(userId: string, value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parts = value.split("/"), [owner, file] = parts;
  return owner === userId && parts.length === 2 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i.test(file || "") ? value : null;
}
export function isJpeg(bytes: Uint8Array) {
  return bytes.length >= 32 && bytes.length <= avatarLimit && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217;
}
