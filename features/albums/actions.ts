"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { albumSchema, todayInKorea } from "@/lib/albums";
import { requireUser } from "@/lib/auth/user";

export type AlbumState = { error?: string; fields?: { title?: string; closes_on?: string } };

export async function createAlbum(_: AlbumState, form: FormData): Promise<AlbumState> {
  const input = albumSchema(todayInKorea()).safeParse({
    id: form.get("id") ?? randomUUID(),
    title: form.get("title"),
    purpose: form.get("purpose") || null,
    cover_color: form.get("cover_color"),
    closes_on: form.get("closes_on") || null,
  });
  if (!input.success) {
    const { fieldErrors } = z.flattenError(input.error);
    const fields = { title: fieldErrors.title?.[0], closes_on: fieldErrors.closes_on?.[0] };
    return fields.title || fields.closes_on ? { fields } : { error: "입력한 내용을 확인해 주세요." };
  }

  const { supabase } = await requireUser("/albums/new");
  const { error } = await supabase.from("albums").insert(input.data);
  // The form picks the id, so sending it twice finds the album already there.
  if (error && error.code !== "23505") {
    console.error("createAlbum", error.code, error.message);
    return { error: "앨범을 만들지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요." };
  }
  redirect(`/albums/${input.data.id}`);
}
