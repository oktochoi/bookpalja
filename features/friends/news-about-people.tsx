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
  const started = useRef(false);
  const waited = useRef(waiting);
  useEffect(() => {
    if (waited.current && opens) router.replace(opens);
    waited.current = waiting;
  }, [waiting, opens, router]);
  useSignal(`person:${userId}`, {
    onSignal: () => router.refresh(),
    onCheck: (again) => {
      // The page was just made when listening first begins.
      if (waiting || (again && started.current)) router.refresh();
      started.current = true;
    },
  });
  return null;
}
