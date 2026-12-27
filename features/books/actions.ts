"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { type NewBook, bookMemories, bookTitleSchema, newBookSchema, offered } from "@/lib/books";
import { DAILY_LIMIT, TOO_MUCH_TODAY } from "@/lib/limits";
import { newBook } from "@/lib/print/new-book";

type Result = { error?: string };
const FAILED = "책을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";

export async function createBook(input: NewBook): Promise<Result> {
  const parsed = newBookSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, albumId, title, coverId } = parsed.data;
  const { supabase } = await requireUser(`/albums/${albumId}/books/new`);
  const photos = coverId ? offered((await bookMemories(supabase, albumId)) ?? []).flatMap((memory) => memory.photos) : [];
  const cover = photos.find((photo) => photo.id === coverId);
  if (coverId && !cover) return { error: "표지 사진을 쓸 수 없어요. 다른 사진을 골라 주세요." };
  const { error } = await supabase.from("books").insert({ id, album_id: albumId, title, document: newBook(title, cover) });
  // The form picks the id, so a repeat after a lost answer finds its own book.
  if (error && error.code !== "23505") {
    console.error("createBook", error.code, error.message);
    return { error: error.code === "42501" ? "이 앨범에 함께하는 사람만 책을 만들 수 있어요." : error.code === DAILY_LIMIT ? TOO_MUCH_TODAY : FAILED };
  }
  revalidatePath(`/albums/${albumId}`);
  revalidatePath("/library");
  redirect(`/books/${id}/edit`);
}

const isId = (id: string) => z.uuid().safeParse(id).success;

export async function renameBook(albumId: string, id: string, input: string): Promise<Result> {
  if (!isId(id) || !isId(albumId)) return { error: "책을 찾지 못했어요." };
  const title = bookTitleSchema.safeParse(input);
  if (!title.success) return { error: title.error.issues[0].message };
  const { supabase } = await requireUser(`/albums/${albumId}`);
  const { data, error } = await supabase.from("books").update({ title: title.data }).eq("id", id).select("id");
  if (error || !data.length) {
    if (error) console.error("renameBook", error.code, error.message);
    return { error: "제목을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath(`/albums/${albumId}`);
  revalidatePath("/library");
  revalidatePath(`/books/${id}/edit`);
  return {};
}

/** `leave`: go to the album, because the page of the deleted book is on screen. */
export async function deleteBook(albumId: string, id: string, leave: boolean): Promise<Result> {
  if (!isId(id) || !isId(albumId)) return { error: "지울 책을 찾지 못했어요." };
  const { supabase } = await requireUser(`/albums/${albumId}`);
  const { data, error } = await supabase.from("books").delete().eq("id", id).select("id");
  if (error || !data.length) return { error: "책을 지우지 못했어요. 잠시 후 다시 시도해 주세요." };
  revalidatePath(`/albums/${albumId}`);
  revalidatePath("/library");
  if (leave) redirect(`/albums/${albumId}?tab=books`);
  return {};
}
