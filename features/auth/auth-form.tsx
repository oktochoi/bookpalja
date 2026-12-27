"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { type AuthState, keepGuest, login, requestPasswordReset, signup, updatePassword } from "./actions";

const FORMS = {
  login: { action: login, submit: "로그인", busy: "로그인하는 중…" },
  signup: { action: signup, submit: "가입하고 시작하기", busy: "가입하는 중…" },
  forgot: { action: requestPasswordReset, submit: "재설정 메일 받기", busy: "보내는 중…" },
  keep: { action: keepGuest, submit: "확인 메일 받기", busy: "보내는 중…" },
  update: { action: updatePassword, submit: "비밀번호 바꾸기", busy: "바꾸는 중…" },
};

export function AuthForm({ kind, next }: { kind: keyof typeof FORMS; next?: string }) {
  const { action, submit, busy } = FORMS[kind];
  const [state, run, pending] = useActionState<AuthState, FormData>(action, {});
  const isNew = kind === "signup" || kind === "update";
  const query = next ? `?next=${encodeURIComponent(next)}` : "";

  if (state.sentTo) {
    return (
      <div role="status" className="border-t-2 border-foreground pt-5 leading-relaxed">
        <p className="text-lg font-bold">메일함을 확인해 주세요.</p>
        <p className="mt-2 break-words [word-break:keep-all]">
          <strong className="[word-break:break-all]">{state.sentTo}</strong>로 {kind === "signup" || kind === "keep" ? "확인" : "비밀번호 재설정"} 링크를 보냈어요. 지금 쓰는 이 브라우저에서 열어 주세요.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {kind === "keep" ? "링크를 누르고 비밀번호를 정하면 끝나요." : kind === "signup" ? "이미 가입한 주소라면 메일이 오지 않아요. 바로 로그인해 주세요." : "가입하지 않은 주소라면 메일이 오지 않아요."}
        </p>
        {kind !== "keep" && <Link href={`/login${query}`} className="mt-4 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">로그인으로</Link>}
      </div>
    );
  }

  return (
    <form action={run} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {kind === "signup" && (
        <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} hint="앨범에서 친구들에게 보이는 이름이에요." defaultValue={state.values?.name} error={state.fields?.name} />
      )}
      {kind !== "update" && (
        <TextField label="이메일" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} error={state.fields?.email} />
      )}
      {kind !== "forgot" && kind !== "keep" && (
        <TextField label={kind === "update" ? "새 비밀번호" : "비밀번호"} name="password" type="password" autoComplete={isNew ? "new-password" : "current-password"} hint={isNew ? "8자 이상" : undefined} error={state.fields?.password} />
      )}
      {state.error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{state.error}</p>}
      <Button className="h-12 w-full text-base font-bold" disabled={pending}>{pending ? busy : submit}</Button>
      {kind === "login" && (
        <div className="flex flex-wrap justify-between gap-x-4 text-sm">
          <Link href={`/signup${query}`} className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">처음이에요, 가입할게요</Link>
          <Link href="/auth/forgot-password" className="inline-flex min-h-11 items-center underline underline-offset-4">비밀번호 찾기</Link>
        </div>
      )}
      {(kind === "signup" || kind === "forgot") && (
        <Link href={`/login${query}`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">이미 계정이 있어요</Link>
      )}
    </form>
  );
}
