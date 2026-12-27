"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type NewAlbum, albumSchema, coverSchema, todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export type AlbumState = { error?: string; fields?: { title?: string; closes_on?: string; custom_category?: string } };
const FAILED = "앨범을 만들지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요.";

export async function createAlbum(album: NewAlbum): Promise<AlbumState> {
  const input = albumSchema(todayInKorea()).safeParse(album);
  if (!input.success) {
    const { fieldErrors } = z.flattenError(input.error);
    const fields = { title: fieldErrors.title?.[0], closes_on: fieldErrors.closes_on?.[0], custom_category: fieldErrors.custom_category?.[0] };
    return Object.values(fields).some(Boolean) ? { fields } : { error: "입력한 내용을 확인해 주세요." };
  }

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
    return { error: FAILED };
  }
  revalidatePath("/library");
  return {};
}

export async function setAlbumCover(input: z.input<typeof coverSchema>): Promise<{ error?: string }> {
  const cover = coverSchema.safeParse(input);
  if (!cover.success) return { error: "표지에 넣을 사진을 확인해 주세요." };
  const { albumId, ...rest } = cover.data;
  const { supabase } = await requireUser("/albums/new");
  const { error } = await supabase.rpc("set_album_cover", { target_album: albumId, ...rest });
  if (error) {
    console.error("setAlbumCover", error.code, error.message);
    return { error: "표지를 저장하지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath("/library");
  return {};
}
