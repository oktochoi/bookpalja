import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** A client acting as the signed-in user; RLS decides what it can reach. */
export async function requireUser(next: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, userId: data.claims.sub };
}
