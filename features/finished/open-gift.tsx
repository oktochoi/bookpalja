"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { GUEST_NAME } from "@/lib/finished";
import { createClient } from "@/lib/supabase/client";
import { openGift } from "./actions";

const PROBLEMS: Record<string, string> = {
  anonymous_provider_disabled: "지금은 로그인해야 열 수 있어요. 아래에서 로그인하거나 가입해 주세요.",
  over_request_rate_limit: "이 인터넷 연결에서 여는 사람이 너무 많았어요. 잠시 후 다시 시도하거나 로그인해 주세요.",
};

/** Opens without an account. The browser signs in itself, because Supabase counts such sign-ins per address. */
export function OpenGift({ token }: { token: string }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const open = () =>
    start(async () => {
      setError(undefined);
      try {
        const { auth } = createClient();
        const { data } = await auth.getSession();
        if (!data.session) {
          const { error: refused } = await auth.signInAnonymously({ options: { data: { display_name: GUEST_NAME } } });
          if (refused) return setError(PROBLEMS[refused.code ?? ""] ?? "책을 열지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
      } catch {
        return setError("연결이 끊겼어요. 다시 시도해 주세요.");
      }
      const result = await openGift(token).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      setError(result?.error);
    });
  return (
    <div>
      <Button type="button" className="h-12 w-full text-base font-bold" disabled={pending} onClick={open}>{pending ? "여는 중…" : "책 열어보기"}</Button>
      {error && <p role="alert" className="mt-3 break-keep text-sm font-bold text-destructive">{error}</p>}
    </div>
  );
}
