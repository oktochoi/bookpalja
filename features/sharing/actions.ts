"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { GIFT_MESSAGE_MAX, isGiftToken } from "@/lib/sharing";

type Result = { error?: string };
const FAILED = "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
const isId = (id: unknown) => z.uuid().safeParse(id).success;
const PROBLEMS: Record<string, string> = {
  "22023": "아직 빈 책이에요. 사진이나 글을 넣은 다음 공유해 주세요.",
  P0001: "더 이상 쓸 수 없는 사진이나 글이 있어요. 책을 열면 그 부분이 빠져요. 확인한 다음 다시 공유해 주세요.",
};
function problem(error: { code: string; message: string }): Result {
  console.error("sharing", error.code, error.message);
  return { error: PROBLEMS[error.code] ?? FAILED };
}
const refresh = (bookId: string) => {
  revalidatePath(`/books/${bookId}/share`);
  revalidatePath("/read/[sharedId]", "page");
  revalidatePath("/library");
};

/** People with the gift see the book as it was sent; this sends it again. */
export async function sendAgain(bookId: string): Promise<Result> {
  if (!isId(bookId)) return { error: FAILED };
  const { supabase } = await requireUser(`/books/${bookId}/share`);
  const { error } = await supabase.rpc("publish_book", { target_book: bookId });
  if (error) return problem(error);
  refresh(bookId);
  return {};
}

/** The link is shown once: the database keeps only its hash. */
export async function createGift(bookId: string, input: string): Promise<Result & { token?: string }> {
  const message = z.string().transform((text) => text.replace(/\r\n?/g, "\n").trim()).safeParse(input);
  if (!isId(bookId) || !message.success) return { error: FAILED };
  if ([...message.data].length > GIFT_MESSAGE_MAX) return { error: `한마디는 ${GIFT_MESSAGE_MAX}자까지 쓸 수 있어요.` };
  const { supabase } = await requireUser(`/books/${bookId}/share`);
  const { data, error } = await supabase.rpc("create_gift", { target_book: bookId, message: message.data });
  if (error) return problem(error);
  refresh(bookId);
  return { token: data };
}

export async function takeBackGift(bookId: string): Promise<Result> {
  if (!isId(bookId)) return { error: FAILED };
  const { supabase } = await requireUser(`/books/${bookId}/share`);
  const { error } = await supabase.rpc("take_back_gift", { target_book: bookId });
  if (error) return problem(error);
  refresh(bookId);
  revalidatePath("/albums/[albumId]/friends", "page");
  return {};
}

/** Asks the writers whose photos this gift leaves out. */
export async function askForGift(bookId: string): Promise<Result> {
  if (!isId(bookId)) return { error: FAILED };
  const { supabase } = await requireUser(`/books/${bookId}/share`);
  const { error } = await supabase.rpc("ask_for_gift", { target_book: bookId });
  if (error) {
    console.error("askForGift", error.code, error.message);
    return { error: "부탁하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath(`/books/${bookId}/share`);
  return {};
}

export async function openGift(token: string): Promise<Result> {
  if (!isGiftToken(token)) return { error: "선물 링크를 다시 확인해 주세요." };
  const { supabase } = await requireUser(`/gift/${token}`);
  const { data, error } = await supabase.rpc("open_gift", { token });
  if (error?.code === "22023") return { error: "이 책을 열 수 없어요. 보낸 사람에게 확인해 주세요." };
  if (error?.code === "54000") return { error: "이 링크로는 더 많은 사람이 열 수 없어요. 보낸 사람에게 확인해 주세요." };
  if (error) return problem(error);
  revalidatePath("/library");
  redirect(`/read/${data}`);
}
