"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { GIFT_MESSAGE_MAX, isGiftToken } from "@/lib/finished";

type Result = { error?: string };
const FAILED = "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
const isId = (id: unknown) => z.uuid().safeParse(id).success;
const PROBLEMS: Record<string, string> = {
  "55000": "그사이 책이 바뀌었어요. 새로고침해서 바뀐 모습을 확인해 주세요.",
  "22023": "아직 빈 책이에요. 사진이나 글을 넣은 다음 완성해 주세요.",
  P0001: "더 이상 쓸 수 없는 사진이나 글이 있어요. 책을 열면 그 부분이 빠져요. 확인한 다음 다시 완성해 주세요.",
};

const refreshShelves = () => {
  revalidatePath("/library");
  revalidatePath("/albums/[albumId]", "page");
};

/** `revision` is the version on screen, so nobody finishes pages they have not seen. */
export async function finishBook(bookId: string, revision: number): Promise<Result> {
  if (!isId(bookId) || !Number.isInteger(revision)) return { error: FAILED };
  const { supabase } = await requireUser(`/books/${bookId}/finish`);
  const { data, error } = await supabase.rpc("finish_book", { target_book: bookId, seen_revision: revision });
  if (error) {
    console.error("finishBook", error.code, error.message);
    return { error: PROBLEMS[error.code] ?? "책을 완성하지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  refreshShelves();
  redirect(`/finished/${data}`);
}

export async function shareFinished(id: string, shared: boolean): Promise<Result> {
  if (!isId(id)) return { error: FAILED };
  const { supabase } = await requireUser(`/finished/${id}`);
  const { data, error } = await supabase.from("finished_books").update({ shared: shared === true }).eq("id", id).select("id");
  if (error || !data.length) return { error: FAILED };
  refreshShelves();
  revalidatePath(`/finished/${id}`);
  return {};
}

export async function deleteFinished(id: string): Promise<Result> {
  if (!isId(id)) return { error: FAILED };
  const { supabase } = await requireUser(`/finished/${id}`);
  const { data, error } = await supabase.from("finished_books").delete().eq("id", id).select("id");
  if (error || !data.length) return { error: "책을 지우지 못했어요. 잠시 후 다시 시도해 주세요." };
  refreshShelves();
  redirect("/library");
}

/** The link is shown once: the database keeps only its hash. */
export async function createGift(id: string, input: string): Promise<Result & { token?: string }> {
  const message = z.string().transform((text) => text.replace(/\r\n?/g, "\n").trim()).safeParse(input);
  if (!isId(id) || !message.success) return { error: FAILED };
  if ([...message.data].length > GIFT_MESSAGE_MAX) return { error: `한마디는 ${GIFT_MESSAGE_MAX}자까지 쓸 수 있어요.` };
  const { supabase } = await requireUser(`/finished/${id}`);
  const { data, error } = await supabase.rpc("create_gift", { target: id, message: message.data });
  if (error) {
    console.error("createGift", error.code, error.message);
    return { error: "선물 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath(`/finished/${id}`);
  return { token: data };
}

export async function takeBackGift(id: string): Promise<Result> {
  if (!isId(id)) return { error: FAILED };
  const { supabase } = await requireUser(`/finished/${id}`);
  const { error } = await supabase.rpc("take_back_gift", { target: id });
  if (error) return { error: FAILED };
  revalidatePath(`/finished/${id}`);
  return {};
}

export async function openGift(token: string): Promise<Result> {
  if (!isGiftToken(token)) return { error: "선물 링크를 다시 확인해 주세요." };
  const { supabase } = await requireUser(`/gift/${token}`);
  const { data, error } = await supabase.rpc("open_gift", { token });
  if (error?.code === "22023") return { error: "이 책을 열 수 없어요. 보낸 사람에게 확인해 주세요." };
  if (error?.code === "54000") return { error: "이 링크로는 더 많은 사람이 열 수 없어요. 보낸 사람에게 확인해 주세요." };
  if (error) {
    console.error("openGift", error.code, error.message);
    return { error: FAILED };
  }
  revalidatePath("/library");
  redirect(`/finished/${data}`);
}
