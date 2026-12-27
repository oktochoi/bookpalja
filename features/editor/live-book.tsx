"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useBookSignal } from "./use-book-signal";

/** Keeps an open book up to date. The page is read again on the server, which checks who may see it. */
export function LiveBook({ bookId, version }: { bookId: string; version: string }) {
  const router = useRouter();
  const [first] = useState(version);
  const refresh = () => startTransition(() => router.refresh());
  const live = useBookSignal(bookId, {
    onSignal: refresh,
    onCheck: async () => {
      const { data, error } = await createClient().rpc("album_book_version", { target_book: bookId });
      if (!error && data !== version) refresh();
    },
  });
  return (
    <p role="status" className="mb-3 min-h-5 break-keep text-sm text-muted-foreground">
      {live === false ? "실시간 연결을 다시 시도하는 중이에요. 그동안 바뀐 내용은 조금 늦게 보여요." : version !== first ? "바뀐 내용을 반영했어요." : live ? "고치는 내용이 바로 보여요." : ""}
    </p>
  );
}
