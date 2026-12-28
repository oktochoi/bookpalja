import { useEffect, useEffectEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const LIVE_CHECK_MS = 60_000;
const OFFLINE_CHECK_MS = 10_000;

/**
 * Listens on a private channel of the database; null: not at all.
 * Signals can get lost, so `onCheck` also runs now and then: `again` is true when
 * listening (re)started or the page is looked at again.
 */
export function useSignal(topic: string | null, { onSignal, onCheck }: { onSignal: (event: string, payload: Record<string, unknown>) => void; onCheck: (again: boolean) => void }) {
  /** Null until the first answer. */
  const [live, setLive] = useState<boolean | null>(null);
  const signal = useEffectEvent(onSignal);
  const check = useEffectEvent((again: boolean) => { if (!document.hidden) onCheck(again); });

  useEffect(() => {
    if (!topic) return;
    const supabase = createClient();
    let stopped = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    void supabase.realtime.setAuth().then(() => {
      if (stopped) return;
      channel = supabase
        .channel(topic, { config: { private: true } })
        .on("broadcast", { event: "*" }, ({ event, payload }) => signal(event, payload ?? {}))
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
  }, [topic]);

  useEffect(() => {
    if (!topic) return;
    const look = () => check(true);
    const timer = setInterval(() => check(false), live ? LIVE_CHECK_MS : OFFLINE_CHECK_MS);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [topic, live]);
  return live;
}
