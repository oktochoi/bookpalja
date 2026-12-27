"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { type NewBook, bookMemories, draftMemories, newBookSchema } from "@/lib/books";
import { DRAFT_MAX_PAGES, draftBook } from "@/lib/print/draft-book";

type Result = { error?: string };
const FAILED = "책을 만들지 못했어요. 고른 내용은 그대로 있으니 잠시 후 다시 시도해 주세요.";

export async function createBookFromAlbum(input: NewBook): Promise<Result> {
  const parsed = newBookSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, albumId, title, memoryIds } = parsed.data;
  const { supabase } = await requireUser(`/albums/${albumId}/books/new`);
  const memories = await bookMemories(supabase, albumId);
  if (!memories) return { error: FAILED };
  const chosen = new Set(memoryIds);
  const picked = memories.filter((memory) => chosen.has(memory.id));
  if (picked.length !== chosen.size) return { error: "그사이 지워졌거나 책에 담을 수 없게 된 기록이 있어요. 새로고침한 다음 다시 골라 주세요." };

  const document = draftBook(title, draftMemories(picked));
  if (!document) return { error: `책은 ${DRAFT_MAX_PAGES}쪽까지 만들 수 있어요. 기록을 조금 줄여 주세요.` };
  const { error } = await supabase.from("books").insert({ id, album_id: albumId, title, document });
  // The form picks the id, so a repeat after a lost answer finds its own book.
  if (error && error.code !== "23505") {
    console.error("createBook", error.code, error.message);
    return { error: error.code === "42501" ? "책은 앨범을 만든 사람만 만들 수 있어요." : FAILED };
  }
  revalidatePath(`/albums/${albumId}`);
  revalidatePath("/library");
  redirect(`/books/${id}/edit`);
}

export async function deleteBook(albumId: string, id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(albumId).success) return { error: "지울 책을 찾지 못했어요." };
  const { supabase } = await requireUser(`/albums/${albumId}`);
  const { data, error } = await supabase.from("books").delete().eq("id", id).select("id");
  if (error || !data.length) return { error: "책을 지우지 못했어요. 잠시 후 다시 시도해 주세요." };
  revalidatePath(`/albums/${albumId}`);
  revalidatePath("/library");
  redirect(`/albums/${albumId}`);
}
