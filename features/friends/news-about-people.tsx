"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useSignal } from "@/lib/use-signal";

/**
 * Shows requests, answers and people leaving as they happen, by asking the server for
 * the page again. `waiting`: an answer is expected, so it also looks by itself.
 * `opens`: where to go once it is there.
 */
export function NewsAboutPeople({ userId, waiting = false, opens = null }: { userId: string; waiting?: boolean; opens?: string | null }) {
  const router = useRouter();
  const waited = useRef(waiting);
  useEffect(() => {
    if (waited.current && opens) router.replace(opens);
    waited.current = waiting;
  }, [waiting, opens, router]);
  useSignal(`person:${userId}`, {
    onSignal: () => router.refresh(),
    // Also when listening begins: something may have come after the page was made.
    onCheck: (again) => {
      if (waiting || again) router.refresh();
    },
  });
  return null;
}
