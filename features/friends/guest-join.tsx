"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { createClient } from "@/lib/supabase/client";
import { askToJoin } from "./actions";

const PROBLEMS: Record<string, string> = {
  anonymous_provider_disabled: "지금은 가입 없이 참여할 수 없어요. 아래의 ‘가입하고 참여하기’를 눌러 주세요.",
  over_request_rate_limit: "이 인터넷 연결에서 참여가 너무 많았어요. 잠시 후 다시 시도하거나 가입해 주세요.",
};

/** Joining with just a name. The browser signs in itself, because Supabase counts such sign-ins per address. */
export function GuestJoin({ token }: { token: string }) {
  const [error, setError] = useState<string>();
  const [nameError, setNameError] = useState<string>();
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).replace(/\s+/g, " ").trim();
    setNameError(name ? undefined : "친구가 알아볼 이름을 적어 주세요.");
    setError(undefined);
    if (!name) return;
    start(async () => {
      try {
        const { auth } = createClient();
        // Signed in by an earlier press whose request did not get through.
        const { data } = await auth.getSession();
        if (!data.session) {
          const { error: refused } = await auth.signInAnonymously({ options: { data: { display_name: name } } });
          if (refused) return setError(PROBLEMS[refused.code ?? ""] ?? "참여하지 못했어요. 잠시 후 다시 시도해 주세요.");
        }
        setError((await askToJoin(token)).error);
      } catch {
        setError("연결이 끊겼어요. 다시 시도해 주세요.");
      }
    });
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-3 text-left text-foreground">
      <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} hint="앨범에서 친구들에게 보여요. 가입은 하지 않아도 돼요." error={nameError} disabled={pending} />
      {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
      <Button className="h-12 w-full text-base font-bold" disabled={pending}>{pending ? "요청하는 중…" : "이름만 적고 참여하기"}</Button>
    </form>
  );
}
