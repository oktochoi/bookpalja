type Env = Record<string, string | undefined>;

/** Where links in previews point: the public address, or this very deployment while it is a preview. */
export function siteUrl(env: Env = process.env) {
  const host = env.VERCEL_ENV === "production" ? (env.VERCEL_PROJECT_PRODUCTION_URL ?? env.VERCEL_URL) : env.VERCEL_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}

/** What is wrong with the settings, or null. The values themselves are never in the answer. */
export function envProblem(env: Env = process.env): string | null {
  const [address, key] = [env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY];
  if (!address) return "NEXT_PUBLIC_SUPABASE_URL is missing.";
  if (!/^https:\/\/[^/\s]+\/?$/.test(address)) return "NEXT_PUBLIC_SUPABASE_URL must be an https address without a path.";
  if (!key) return "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing.";
  // Everything NEXT_PUBLIC_ is sent to every visitor, so a server key here gives everything away.
  if (key.startsWith("sb_secret_") || roleOf(key) === "service_role") return "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key, and replace the secret one in Supabase.";
  return null;
}

function roleOf(key: string): unknown {
  try {
    return JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString()).role;
  } catch {
    return null;
  }
}
