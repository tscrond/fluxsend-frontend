export function resolveEmbedLink(
  embedLink: string | undefined,
  sharingToken: string,
  origin: string = window.location.origin,
): string {
  const trimmed = embedLink?.trim();
  if (trimmed) return trimmed;
  return `${origin}/embed/${encodeURIComponent(sharingToken)}`;
}
