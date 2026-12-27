import { useEffect, useEffectEvent } from "react";
import { createClient } from "@/lib/supabase/client";

const RENEW_MS = 7_000; // held for 20 seconds each time

/** Keeps the text being typed in for this window. The database decides; without a connection typing goes on. */
export function useTextHold({ bookId, session, part, onHeld, onRefused, save }: {
  bookId: string | null;
  session: string;
  part: string | null;
  /** The revision of the book at that moment, to see the latest words. */
  onHeld: (revision: number) => void;
  onRefused: (user: string) => void;
  save: () => Promise<boolean>;
}) {
  const held = useEffectEvent(onHeld);
  const refused = useEffectEvent(onRefused);
  const finish = useEffectEvent(save);
  useEffect(() => {
    if (!bookId || !part) return;
    const target = { target_book: bookId, part, this_session: session };
    let stopped = false;
    const hold = async () => {
      const { data } = await createClient().rpc("hold_text", target);
      if (stopped || !data) return;
      if (data.held) held(data.revision);
      else refused(data.by);
    };
    void hold();
    const timer = setInterval(hold, RENEW_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
      // The last words first: once let go, the next person may start from them.
      void finish().then(async (ok) => { if (ok) await createClient().rpc("release_text", target); });
    };
  }, [bookId, session, part]);
}
