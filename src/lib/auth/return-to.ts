export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string") return "/";
  if (["/guardados", "/mis-eventos", "/configuracion", "/?publicar=1#mapa"].includes(value)) return value;
  if (/^\/evento\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return value;
  return "/";
}
