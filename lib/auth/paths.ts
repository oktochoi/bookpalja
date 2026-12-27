export const HOME_AFTER_LOGIN = "/library";
const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/invite", "/gift", "/about", "/help", "/contact", "/terms", "/privacy", "/licenses"];

export const isPublicPath = (pathname: string) =>
  pathname === "/" || PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));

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
