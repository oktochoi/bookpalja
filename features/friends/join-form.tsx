"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { PermissionChecks } from "@/features/memories/sharing-fields";
import type { Defaults } from "@/lib/consent";
import { createClient } from "@/lib/supabase/client";
import { askToJoin } from "./actions";

const PROBLEMS: Record<string, string> = {
  anonymous_provider_disabled: "지금은 가입 없이 참여할 수 없어요. 아래의 ‘가입하고 참여하기’를 눌러 주세요.",
  over_request_rate_limit: "이 인터넷 연결에서 참여가 너무 많았어요. 잠시 후 다시 시도하거나 가입해 주세요.",
};

/**
 * Asking to join. `named`: signed in already, otherwise a name is enough. The browser signs in
 * itself, because Supabase counts such sign-ins per address. `asks`: the database keeps the answers.
 */
export function JoinForm({ token, named, asks }: { token: string; named: boolean; asks: boolean }) {
  const [answers, setAnswers] = useState<Defaults>({ print: false, gift: false });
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
        setError((await askToJoin(token, asks ? answers : null, name)).error);
      } catch {
        setError("연결이 끊겼어요. 다시 시도해 주세요.");
      }
    });
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4 text-left text-foreground">
      {!named && <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} hint="앨범 멤버에게 보여요. 가입은 하지 않아도 돼요." error={nameError} disabled={pending} />}
      {asks && (
        <fieldset disabled={pending} className="border-t pt-3 text-sm">
          <legend className="sr-only">다른 멤버가 만든 책에 내 사진 쓰기</legend>
          <p aria-hidden className="font-bold">다른 멤버가 만든 책에 내 사진 쓰기</p>
          <PermissionChecks value={answers} onChange={setAnswers} />
          <p className="break-keep text-muted-foreground">고르지 않아도 참여할 수 있고, 기록마다 바꿀 수 있어요.</p>
        </fieldset>
      )}
      {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
      <Button size="lg" className="w-full" disabled={pending}>{pending ? "요청하는 중…" : named ? "참여 요청하기" : "이름만 적고 참여하기"}</Button>
    </form>
  );
}
