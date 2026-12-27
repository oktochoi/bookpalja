import type { Cover } from "@/lib/albums";
import type { createClient } from "@/lib/supabase/server";

const PLAIN: Cover & { custom: string | null } = { style: "classic", layout: null, photos: [], custom: null };

/** Designs of albums, asked for apart from the albums so that those also open before
 * 20261228090000_album_covers.sql was run. Without an answer a cover is plain. */
export async function albumCovers(supabase: Awaited<ReturnType<typeof createClient>>, only?: string) {
  const query = supabase.from("albums").select("id,cover_style,cover_layout,cover_photos,custom_category");
  const { data, error } = await (only ? query.eq("id", only) : query.order("created_at", { ascending: false })).limit(100);
  if (error) console.error("album covers", error.code, error.message);
  const covers = new Map(data?.map((album) => [album.id, { style: album.cover_style, layout: album.cover_layout, photos: album.cover_photos, custom: album.custom_category }]));
  return (id: string) => covers.get(id) ?? PLAIN;
}

export const photoAddresses = (ids: string[]) => ids.map((id) => `/api/photos/${id}/view`);
