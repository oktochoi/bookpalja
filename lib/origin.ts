import { headers } from "next/headers";

/** Where this request came in, for links to hand on. */
export async function origin() {
  const from = await headers();
  const host = from.get("x-forwarded-host") ?? from.get("host") ?? "";
  return `${from.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}
