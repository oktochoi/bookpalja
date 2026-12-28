"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type NewAlbum, albumSchema, coverSchema, todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";
import { DAILY_LIMIT, TOO_MUCH_TODAY } from "@/lib/limits";
import { BUCKET, photoPaths } from "@/lib/memories";

export type AlbumState = { error?: string; fields?: { title?: string; closes_on?: string; custom_category?: string } };
const FAILED = "앨범을 만들지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요.";
const NOT_SAVED = "저장하지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요.";

function problems(error: z.ZodError<z.output<ReturnType<typeof albumSchema>>>): AlbumState {
  const { fieldErrors } = z.flattenError(error) as { fieldErrors: Record<string, string[] | undefined> };
  const fields = { title: fieldErrors.title?.[0], closes_on: fieldErrors.closes_on?.[0], custom_category: fieldErrors.custom_category?.[0] };
  return Object.values(fields).some(Boolean) ? { fields } : { error: "입력한 내용을 확인해 주세요." };
}

export async function createAlbum(album: NewAlbum): Promise<AlbumState> {
  const input = albumSchema(todayInKorea()).safeParse(album);
  if (!input.success) return problems(input.error);

  const { supabase } = await requireUser("/albums/new");
  const { id, ...content } = input.data;
  const created = await supabase.from("albums").insert(input.data);
  // The form picks the id, so sending it again after a failed photo or a lost answer
  // finds the album already there. It may have been changed in between.
  const error = created.error?.code === "23505" ? await changed() : created.error;
  async function changed() {
    const { data, error } = await supabase.from("albums").update(content).eq("id", id).select("id");
    return error ?? (data.length ? null : { code: "not-mine", message: "" });
  }
  if (error) {
    console.error("createAlbum", error.code, error.message);
    return { error: error.code === DAILY_LIMIT ? TOO_MUCH_TODAY : FAILED };
  }
  revalidatePath("/library");
  return {};
}

export async function changeAlbum(album: NewAlbum): Promise<AlbumState> {
  if (!z.uuid().safeParse(album?.id).success) return { error: NOT_SAVED };
  const { supabase } = await requireUser(`/albums/${album.id}/edit`);
  const before = await supabase.from("albums").select("closes_on").eq("id", album.id).maybeSingle();
  // A deadline that has passed since may stay as it is.
  const kept = before.data?.closes_on;
  const input = albumSchema(kept && kept === album.closes_on ? kept : todayInKorea()).safeParse(album);
  if (!input.success) return problems(input.error);
  const { id, ...content } = input.data;
  const { data, error } = await supabase.from("albums").update(content).eq("id", id).select("id");
  if (error || !data.length) { // no row: not theirs, which the policies decide
    console.error("changeAlbum", error?.code ?? "not-mine", error?.message);
    return { error: NOT_SAVED };
  }
  revalidatePath("/library");
  revalidatePath(`/albums/${id}`, "layout");
  return {};
}

/** `unused`: photos sent for this cover and then left out. */
export async function setAlbumCover({ unused = [], ...input }: z.input<typeof coverSchema> & { unused?: string[] }): Promise<{ error?: string }> {
  const cover = coverSchema.safeParse(input);
  if (!cover.success || !z.array(z.uuid()).max(100).safeParse(unused).success) return { error: "표지에 넣을 사진을 확인해 주세요." };
  const { albumId, ...rest } = cover.data;
  const { supabase } = await requireUser(`/albums/${albumId}/edit`);
  const before = await supabase.from("albums").select("cover_photos").eq("id", albumId).maybeSingle();
  const { error } = await supabase.rpc("set_album_cover", { target_album: albumId, ...rest });
  if (error) {
    console.error("setAlbumCover", error.code, error.message);
    return { error: "표지를 저장하지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요." };
  }

  // Nobody sees these any more. Storage refuses those that a memory or a cover shows,
  // so only rows whose files went are deleted.
  const loose = [...new Set([...(before.data?.cover_photos ?? []), ...unused])].filter((id) => !rest.photos.includes(id));
  if (loose.length) {
    const removed = await supabase.storage.from(BUCKET).remove(loose.flatMap(photoPaths));
    const gone = [...new Set(removed.data?.map((file) => file.name.split("/")[0]))];
    const problem = removed.error ?? (gone.length ? (await supabase.from("assets").delete().in("id", gone)).error : null);
    if (problem) console.error("setAlbumCover left files behind", problem.message);
  }
  revalidatePath("/library");
  revalidatePath(`/albums/${albumId}`, "layout");
  return {};
}

/** Kept for the mark on the shelf only; nobody is told who looked when. */
export async function seeAlbum(albumId: string): Promise<void> {
  if (!z.uuid().safeParse(albumId).success) return;
  const { supabase } = await requireUser("/library");
  const { error } = await supabase.rpc("see_album", { target_album: albumId });
  if (error && error.code !== "PGRST202") console.error("seeAlbum", error.code, error.message);
}
