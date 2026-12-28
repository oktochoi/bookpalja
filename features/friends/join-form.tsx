"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { createClient } from "@/lib/supabase/client";
import { askToJoin } from "./actions";

const PROBLEMS: Record<string, string> = {
  anonymous_provider_disabled: "지금은 가입 없이 참여할 수 없어요. 아래의 ‘가입하고 요청하기’를 눌러 주세요.",
  over_request_rate_limit: "이 인터넷 연결에서 참여가 너무 많았어요. 잠시 후 다시 시도하거나 가입해 주세요.",
};

/**
 * Asking to join. `named`: signed in already, otherwise a name is enough. The browser signs in
 * itself, because Supabase counts such sign-ins per address.
 */
export function JoinForm({ token, named }: { token: string; named: boolean }) {
  const [error, setError] = useState<string>();
  const [nameError, setNameError] = useState<string>();
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = named ? undefined : String(new FormData(event.currentTarget).get("name")).replace(/\s+/g, " ").trim();
    setNameError(name === "" ? "멤버들이 알아볼 이름을 적어 주세요." : undefined);
    setError(undefined);
    if (name === "") return;
    start(async () => {
      try {
        if (name) {
          const { auth } = createClient();
          // Signed in already by an earlier press, or to open a gift.
          const { data } = await auth.getSession();
          if (!data.session) {
            const { error: refused } = await auth.signInAnonymously({ options: { data: { display_name: name } } });
            if (refused) return setError(PROBLEMS[refused.code ?? ""] ?? "참여하지 못했어요. 잠시 후 다시 시도해 주세요.");
          }
        }
        setError((await askToJoin(token, name)).error);
      } catch {
        setError("연결이 끊겼어요. 다시 시도해 주세요.");
      }
    });
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4 text-left text-foreground">
      {!named && <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} hint="앨범 멤버에게 보여요. 가입은 하지 않아도 돼요." error={nameError} disabled={pending} />}
      {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
      <Button size="lg" className="w-full" disabled={pending}>{pending ? "요청하는 중…" : "참여 요청하기"}</Button>
    </form>
  );
}
