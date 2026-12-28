export const HOME_AFTER_LOGIN = "/library";
const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/invite", "/gift", "/about", "/help", "/contact", "/terms", "/privacy", "/licenses", "/api/payments"];

export const isPublicPath = (pathname: string) =>
  pathname === "/" || PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

/**
 * Where to go after a link in an email. Supabase puts the whole return address in it,
 * which is our own confirm page with the real destination inside, or just the site.
 */
export function nextFromEmail(next: string | null): string {
  if (!next || !URL.canParse(next)) return safeNext(next);
  const url = new URL(next);
  return url.pathname === "/auth/confirm" ? safeNext(url.searchParams.get("next")) : HOME_AFTER_LOGIN;
}

/** Only addresses inside this site, so a login link cannot send people elsewhere. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return HOME_AFTER_LOGIN;
  const base = "http://site.invalid";
  try {
    const url = new URL(next, base);
    // "/.//evil.test" is on this site but tidies up to "//evil.test", which is not.
    return url.origin === base && !url.pathname.startsWith("//") ? url.pathname + url.search : HOME_AFTER_LOGIN;
  } catch {
    return HOME_AFTER_LOGIN;
  }
}
