import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** What someone's new memories in an album start with. `gift` undefined: not kept by this database yet. */
export type Defaults = { print: boolean; gift?: boolean };

/** Null when the SQL that keeps the answers has not been run. */
export async function myDefaults(supabase: SupabaseClient<Database>, albumId: string, userId: string): Promise<Defaults & { asked: boolean } | null> {
  const { data, error } = await supabase.from("album_members").select("print_default,gift_default").eq("album_id", albumId).eq("user_id", userId).maybeSingle();
  if (error) {
    if (error.code !== "42703") console.error("defaults", error.code, error.message);
    return null;
  }
  return { print: data?.print_default ?? false, gift: data?.gift_default ?? false, asked: data?.print_default !== null };
}
