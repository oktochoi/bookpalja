"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const LIVE_CHECK_MS = 60_000;
const OFFLINE_CHECK_MS = 10_000;

/**
 * Keeps an open book up to date. The signal only says that something changed;
 * the page is then read again on the server, which checks who may see it.
 * Signals can get lost, so the version is also compared now and then.
 */
export function LiveBook({ bookId, version }: { bookId: string; version: string }) {
  const router = useRouter();
  const [live, setLive] = useState<boolean | null>(null);
  const [first] = useState(version);
  const refresh = useEffectEvent(() => startTransition(() => router.refresh()));
  const check = useEffectEvent(async () => {
    if (document.hidden) return;
    const { data, error } = await createClient().rpc("album_book_version", { target_book: bookId });
    if (!error && data !== version) refresh();
  });

  useEffect(() => {
    const supabase = createClient();
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      channel = supabase
        .channel(`book:${bookId}`, { config: { private: true } })
        .on("broadcast", { event: "changed" }, () => refresh())
        .subscribe((status) => {
          if (stopped) return;
          setLive(status === "SUBSCRIBED");
          // Also after a lost connection: catches what changed before listening began.
          if (status === "SUBSCRIBED") void check();
        });
    });
    return () => {
      stopped = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [bookId]);

  useEffect(() => {
    const look = () => void check();
    const timer = setInterval(look, live ? LIVE_CHECK_MS : OFFLINE_CHECK_MS);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [live]);

  return (
    <p role="status" className="mb-3 min-h-5 break-keep text-sm text-muted-foreground">
      {live === false ? "실시간 연결을 다시 시도하는 중이에요. 그동안 바뀐 내용은 조금 늦게 보여요." : version !== first ? "바뀐 내용을 반영했어요." : live ? "고치는 내용이 바로 보여요." : ""}
    </p>
  );
}
