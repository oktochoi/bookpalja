import { useEffect, useEffectEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const LIVE_CHECK_MS = 60_000;
const OFFLINE_CHECK_MS = 10_000;

/**
 * Tells when a book changed. The signal carries only a revision, never contents.
 * Signals can get lost, so `onCheck` also runs now and then: `again` is true when
 * listening (re)started or the page is looked at again.
 */
export function useBookSignal(bookId: string | null, { onSignal, onCheck }: { onSignal: (revision: number) => void; onCheck: (again: boolean) => void }) {
  /** Null until the first answer. */
  const [live, setLive] = useState<boolean | null>(null);
  const signal = useEffectEvent(onSignal);
  const check = useEffectEvent((again: boolean) => { if (!document.hidden) onCheck(again); });

  useEffect(() => {
    if (!bookId) return;
    const supabase = createClient();
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      channel = supabase
        .channel(`book:${bookId}`, { config: { private: true } })
        .on("broadcast", { event: "changed" }, ({ payload }) => signal(Number(payload?.revision)))
        // Somebody is no longer in the album; perhaps the person here.
        .on("broadcast", { event: "room" }, () => check(true))
        .subscribe((status) => {
          if (stopped) return;
          setLive(status === "SUBSCRIBED");
          // Catches what changed before listening began, or while the connection was lost.
          if (status === "SUBSCRIBED") check(true);
        });
    });
    return () => {
      stopped = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [bookId]);

  useEffect(() => {
    if (!bookId) return;
    const look = () => check(true);
    const timer = setInterval(() => check(false), live ? LIVE_CHECK_MS : OFFLINE_CHECK_MS);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [bookId, live]);
  return live;
}
