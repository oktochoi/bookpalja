"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { isInviteToken } from "@/lib/friends";
import { NOT_SHARED, SHARED } from "@/lib/memories";

export type Result = { error?: string };
const FAILED = "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
const isId = (id: string) => z.uuid().safeParse(id).success;
const friendsPath = (albumId: string) => `/albums/${albumId}/friends`;

/** The link is shown once: the database keeps only its hash. */
export async function createInvite(albumId: string): Promise<Result & { token?: string }> {
  if (!isId(albumId)) return { error: FAILED };
  const { supabase } = await requireUser(friendsPath(albumId));
  const { data, error } = await supabase.rpc("create_invite", { target_album: albumId });
  if (error) {
    console.error("createInvite", error.code, error.message);
    return { error: "초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath(friendsPath(albumId));
  return { token: data };
}

export async function closeInvite(albumId: string): Promise<Result> {
  if (!isId(albumId)) return { error: FAILED };
  const { supabase } = await requireUser(friendsPath(albumId));
  const { error } = await supabase.from("album_invites").delete().eq("album_id", albumId);
  if (error) return { error: FAILED };
  revalidatePath(friendsPath(albumId));
  return {};
}

export async function decideMember(albumId: string, userId: string, decision: "approved" | "rejected" | "revoked"): Promise<Result> {
  if (!isId(albumId) || !isId(userId) || !["approved", "rejected", "revoked"].includes(decision)) return { error: FAILED };
  const { supabase } = await requireUser(friendsPath(albumId));
  const { error } = await supabase.rpc("decide_member", { target_album: albumId, target_user: userId, decision });
  if (error) {
    console.error("decideMember", error.code, error.message);
    return { error: FAILED };
  }
  // Nothing changed means it was already decided elsewhere; the fresh list shows it.
  revalidatePath(`/albums/${albumId}`, "layout");
  return {};
}

export async function leaveAlbum(albumId: string): Promise<Result> {
  if (!isId(albumId)) return { error: FAILED };
  const { supabase } = await requireUser(friendsPath(albumId));
  const { error } = await supabase.rpc("leave_album", { target_album: albumId });
  if (error) return { error: FAILED };
  revalidatePath("/library");
  redirect("/library");
}

/** Opens what you wrote while sharing was still asked for, like everything written now. */
export async function shareAllMine(albumId: string): Promise<Result> {
  if (!isId(albumId)) return { error: FAILED };
  const { supabase, userId } = await requireUser(friendsPath(albumId));
  const { error } = await supabase.from("memories").update(SHARED).eq("album_id", albumId).eq("author_id", userId).or(NOT_SHARED);
  if (error) return { error: FAILED };
  revalidatePath(`/albums/${albumId}`, "layout");
  return {};
}

/** `name`: for guests, who may have come in through a gift without giving one. */
export async function askToJoin(token: string, name?: string): Promise<Result> {
  if (!isInviteToken(token)) return { error: "초대 링크를 다시 확인해 주세요." };
  const { supabase, userId, isGuest } = await requireUser(`/invite/${token}`);
  if (name && isGuest) {
    const { error } = await supabase.from("profiles").update({ display_name: name.trim().slice(0, 20) }).eq("id", userId);
    if (error) return { error: FAILED };
  }
  const { error } = await supabase.rpc("join_album", { token, print_ok: true, gift_ok: true });
  if (error?.code === "22023") return { error: "그사이 링크가 꺼졌거나 기간이 지났어요. 새 링크를 부탁해 주세요." };
  if (error?.code === "54000") return { error: "이 앨범에는 더 들어갈 자리가 없어요." };
  if (error) {
    console.error("askToJoin", error.code, error.message);
    return { error: FAILED };
  }
  revalidatePath(`/invite/${token}`);
  return {};
}

/** Puts away what an album answered. */
export async function forgetAnswer(albumId: string): Promise<void> {
  if (!isId(albumId)) return;
  const { supabase } = await requireUser("/library");
  const { error } = await supabase.rpc("forget_answer", { target_album: albumId });
  if (error) console.error("forgetAnswer", error.code, error.message);
  else revalidatePath("/library");
}

/** Someone wants to print a book with photos of yours in it, or to give it to people outside. */
export async function answerAsk(kind: "print" | "gift", albumId: string, bookId: string, allow: boolean): Promise<Result> {
  if (!isId(albumId) || !isId(bookId)) return { error: FAILED };
  const { supabase } = await requireUser(`/albums/${albumId}`);
  const { error } = await supabase.rpc(kind === "gift" ? "answer_gift_ask" : "answer_print_ask", { target_book: bookId, allow: allow === true });
  if (error) {
    console.error("answerAsk", error.code, error.message);
    return { error: FAILED };
  }
  revalidatePath(`/albums/${albumId}`, "layout");
  return {};
}
