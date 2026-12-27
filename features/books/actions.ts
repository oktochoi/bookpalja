"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { type NewBook, newBookSchema } from "@/lib/books";
import { newBook } from "@/lib/print/new-book";

type Result = { error?: string };
const FAILED = "책을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";

export async function createBook(input: NewBook): Promise<Result> {
  const parsed = newBookSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, albumId, title } = parsed.data;
  const { supabase } = await requireUser(`/albums/${albumId}/books/new`);
  const { error } = await supabase.from("books").insert({ id, album_id: albumId, title, document: newBook(title) });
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
