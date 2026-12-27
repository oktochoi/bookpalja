/**
 * The address that statistics may have. Ours can hold an invitation, a gift or what comes
 * after logging in, so only the plain words in the path stay: /albums/[id]/friends.
 */
export function measuredUrl(address: string): string | null {
  if (!URL.canParse(address)) return null;
  const { origin, pathname } = new URL(address);
  return origin + pathname.split("/").map((part) => (/^[a-z-]{0,20}$/.test(part) ? part : "[id]")).join("/");
}

/** Vercel serves the scripts, and takes what they send, under a name it makes up for each build. */
export function isMeasurePath(pathname: string, config = process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG): boolean {
  if (pathname.startsWith("/_vercel/")) return true;
  try {
    const paths = Object.values(JSON.parse(config ?? "{}") as Record<string, object>).flatMap((part) => Object.values(part));
    return paths.some((path) => typeof path === "string" && path.length > 1 && pathname === (path.startsWith("/") ? path : `/${path}`));
  } catch {
    return false;
  }
}
