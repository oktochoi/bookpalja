"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBookSignal } from "./use-book-signal";

/** Keeps an open book up to date. The page is read again on the server, which checks who may see it. */
export function LiveBook({ bookId, version }: { bookId: string; version: string }) {
  const router = useRouter();
  const refresh = () => startTransition(() => router.refresh());
  const live = useBookSignal(bookId, {
    onSignal: refresh,
    onCheck: async () => {
      const { data, error } = await createClient().rpc("album_book_version", { target_book: bookId });
      if (!error && data !== version) refresh();
    },
  });
  // Said only when something is wrong; that it works can be seen.
  return <p role="status" data-live={live} className={live === false ? "mb-3 text-sm text-muted-foreground" : "sr-only"}>{live === false && "다시 연결하는 중…"}</p>;
}
