import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Joined with just a name; the session in this browser is all they have. */
export const isGuest = (claims: { is_anonymous?: boolean }) => claims.is_anonymous === true;

/** A client acting as the signed-in user; RLS decides what it can reach. */
export async function requireUser(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, userId: data.claims.sub, isGuest: isGuest(data.claims) };
}
