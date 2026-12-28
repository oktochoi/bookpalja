"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authLog, explainAuth } from "@/lib/auth/errors";
import { requireUser } from "@/lib/auth/user";
import { BUCKET, photoPaths } from "@/lib/memories";

export type AccountState = { error?: string; password?: string; saved?: boolean; /** Orders have to be finished first. */ orders?: boolean };
const FAILED = "탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.";

export async function rename(name: string): Promise<AccountState> {
  const parsed = z.string().transform((value) => value.replace(/\s+/g, " ").trim()).pipe(z.string().min(1, "다른 사람이 알아볼 이름을 적어 주세요.").max(20, "이름은 20자까지 쓸 수 있어요.")).safeParse(name);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase, userId } = await requireUser("/account");
  const { error } = await supabase.from("profiles").update({ display_name: parsed.data }).eq("id", userId);
  if (error) return { error: "이름을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요." };
  revalidatePath("/", "layout");
  return { saved: true };
}

/** Everything of one's own first, then the files, then the account; a second try goes on where this one stopped. */
export async function deleteAccount(password: string | null): Promise<AccountState> {
  const { supabase, isGuest } = await requireUser("/account");
  if (!isGuest) {
    // Somebody else at an open computer must not be able to do this.
    const { data } = await supabase.auth.getClaims();
    const { auth } = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await auth.signInWithPassword({ email: data?.claims.email ?? "", password: password ?? "" });
    if (error?.code === "invalid_credentials" || !password) return { password: "비밀번호가 맞지 않아요." };
    if (error) return { error: explainAuth(error) };
  }

  const { data: photos, error } = await supabase.rpc("close_account");
  if (error) {
    if (error.message === "open orders") return { orders: true, error: "아직 진행 중인 주문이 있어요. 주문을 취소하거나 책을 받은 다음 탈퇴해 주세요." };
    console.error("close_account", error.code, error.message);
    return { error: FAILED };
  }
  for (let i = 0; i < photos.length; i += 100) {
    const removed = await supabase.storage.from(BUCKET).remove(photos.slice(i, i + 100).flatMap(photoPaths));
    if (removed.error) {
      console.error("deleteAccount files", removed.error.message);
      return { error: "사진 파일을 모두 지우지 못했어요. 다시 누르면 이어서 지워요." };
    }
  }
  const last = await supabase.rpc("delete_account");
  if (last.error) {
    console.error("delete_account", last.error.code, last.error.message);
    return { error: "탈퇴를 마치지 못했어요. 다시 누르면 이어서 지워요." };
  }
  const { error: left } = await supabase.auth.signOut({ scope: "local" });
  if (left) console.error(authLog("deleteAccount", left));
  redirect("/login?notice=bye");
}
