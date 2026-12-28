"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { type NewBook, bookMemories, bookTitleSchema, chosenMemories, newBookSchema, offered } from "@/lib/books";
import { DAILY_LIMIT, TOO_MUCH_TODAY } from "@/lib/limits";
import { albumLook } from "@/lib/albums";
import { firstBook } from "@/lib/print/new-book";

type Result = { error?: string };
const FAILED = "책을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";

export async function createBook(input: NewBook): Promise<Result> {
  const parsed = newBookSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, albumId, title, coverId, template, ask } = parsed.data;
  const { supabase } = await requireUser(`/albums/${albumId}/books/new`);
  const [{ data: album }, all, types] = await Promise.all([supabase.from("albums").select("*").eq("id", albumId).maybeSingle(), bookMemories(supabase, albumId), supabase.rpc("book_part_types")]);
  if (!album || !all) return { error: FAILED };
  // Read again here: what the form was shown may be gone by now, and is not taken from it.
  const memories = offered(all);
  const photos = memories.flatMap((memory) => memory.photos);
  if (coverId && !photos.some((photo) => photo.id === coverId)) return { error: "표지 사진을 쓸 수 없어요. 다른 사진을 골라 주세요." };
  const picked = template ? chosenMemories(memories, template.photoIds, template.memoryIds) : [];
  const found = new Set(picked.flatMap((memory) => [memory.id, ...memory.photos.map((photo) => photo.id)]));
  if (template && (!picked.length || ![...template.photoIds, ...template.memoryIds].every((one) => found.has(one)))) return { error: "고른 기록 중에 더 이상 쓸 수 없는 것이 있어요. 새로고침한 다음 다시 골라 주세요." };
  // A database without decorations could not hold coloured paper.
  const cover = types.data?.includes("shape") ? parsed.data.cover : "plain";
  const { book } = firstBook({ title, cover, coverId, template: cover === "plain" ? null : template }, albumLook(album), photos, picked);
  const { error } = await supabase.from("books").insert({ id, album_id: albumId, title, document: book });
  // The form picks the id, so a repeat after a lost answer finds its own book.
  if (error && error.code !== "23505") {
    console.error("createBook", error.code, error.message);
    return { error: error.code === "42501" ? "이 앨범에 함께하는 사람만 책을 만들 수 있어요." : error.code === DAILY_LIMIT ? TOO_MUCH_TODAY : FAILED };
  }
  if (ask) {
    // The order page offers it again, so the book does not wait for it.
    const asked = await supabase.rpc("ask_to_print", { target_book: id });
    if (asked.error) console.error("createBook ask", asked.error.code, asked.error.message);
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
