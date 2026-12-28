"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { DAILY_LIMIT, TOO_MUCH_TODAY } from "@/lib/limits";
import { BUCKET, type MemoryEdit, type NewMemory, memoryEditSchema, newMemorySchema, photoPaths } from "@/lib/memories";
import type { Database } from "@/lib/supabase/database.types";

type Result = { error?: string };
const FAILED = "저장하지 못했어요. 입력한 내용은 그대로 있으니 잠시 후 다시 시도해 주세요.";

export async function saveMemory(input: NewMemory): Promise<Result> {
  const memory = newMemorySchema.safeParse(input);
  if (!memory.success) return { error: memory.error.issues[0].message };
  const { id, albumId, assetIds, ...content } = memory.data;
  const { supabase } = await requireUser(`/albums/${albumId}/memories/new`);
  const { error } = await supabase.rpc("create_memory", { memory_id: id, target_album: albumId, asset_ids: assetIds, ...content });
  if (error) {
    // The form picks the id: a repeat after a lost answer finds its own memory.
    const saved = error.code === "23505" && (await supabase.from("memories").select("id").eq("id", id).maybeSingle()).data;
    if (!saved) {
      console.error("saveMemory", error.code, error.message);
      return { error: error.code === DAILY_LIMIT ? TOO_MUCH_TODAY : FAILED };
    }
  }
  revalidatePath(`/albums/${albumId}`);
  return {};
}

const EDITED_ELSEWHERE = "다른 곳에서 먼저 수정한 기록이에요. 내 글을 복사해 두고 새로고침한 다음 다시 저장해 주세요.";
const NEEDS_WORDS = "사진이 없는 기록에는 글이 필요해요.";
type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Files of photos that are in no memory any more; those that fail to go stay visible to nobody else. */
async function dropFiles(supabase: Client, assetIds: string[]) {
  if (!assetIds.length) return;
  const removed = await supabase.storage.from(BUCKET).remove(assetIds.flatMap(photoPaths));
  const cleaned = removed.error ?? (await supabase.from("assets").delete().in("id", assetIds)).error;
  if (cleaned) console.error("photos left behind", cleaned.message);
}

async function editWithPhotos(supabase: Client, albumId: string, change: Database["public"]["Functions"]["change_memory"]["Args"]): Promise<Result> {
  if (!change.asset_ids.length && !change.caption) return { error: NEEDS_WORDS };
  const { data: before } = await supabase.from("memory_feed").select("photos").eq("id", change.target_memory).maybeSingle();
  const { data, error } = await supabase.rpc("change_memory", change);
  if (error) {
    console.error("change_memory", error.code, error.message);
    return { error: error.code === "PGRST202" ? "지금은 올린 기록의 사진을 바꿀 수 없어요. 글과 날짜는 바꿀 수 있어요." : FAILED };
  }
  if (data === null) return { error: EDITED_ELSEWHERE };
  await dropFiles(supabase, before?.photos.map(({ id }) => id).filter((id) => !change.asset_ids.includes(id)) ?? []);
  revalidatePath(`/albums/${albumId}`, "layout");
  return {};
}

export async function editMemory(input: MemoryEdit): Promise<Result> {
  const edit = memoryEditSchema.safeParse(input);
  if (!edit.success) return { error: edit.error.issues[0].message };
  const { id, albumId, revision, assetIds, ...content } = edit.data;
  const { supabase } = await requireUser(`/albums/${albumId}/memories/${id}`);
  if (assetIds) return editWithPhotos(supabase, albumId, { target_memory: id, seen: revision, asset_ids: assetIds, ...content });
  const { data, error } = await supabase.from("memories").update(content).eq("id", id).eq("revision", revision).select("id");
  if (error?.code === "22023") return { error: NEEDS_WORDS };
  if (error) {
    console.error("editMemory", error.code, error.message);
    return { error: FAILED };
  }
  if (!data.length) return { error: EDITED_ELSEWHERE };
  revalidatePath(`/albums/${albumId}`, "layout");
  return {};
}

export async function deleteMemory(albumId: string, id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(albumId).success) return { error: "지울 기록을 찾지 못했어요." };
  const { supabase } = await requireUser(`/albums/${albumId}/memories/${id}`);
  const { data: memory } = await supabase.from("memory_feed").select("photos").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("memories").delete().eq("id", id).select("id");
  if (error || !data.length) return { error: "기록을 지우지 못했어요. 잠시 후 다시 시도해 주세요." };

  // The memory is gone either way.
  await dropFiles(supabase, memory?.photos.map((photo) => photo.id) ?? []);
  revalidatePath(`/albums/${albumId}`, "layout");
  redirect(`/albums/${albumId}`);
}
