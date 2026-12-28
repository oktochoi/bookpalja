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
        <p className="mt-3 font-bold [overflow-wrap:anywhere]">{state.sentTo}</p>
        <p className="break-keep">{kind === "forgot" ? "비밀번호 재설정" : "인증"} 메일을 보냈어요.</p>
        <ul className="mt-4 list-disc space-y-1 break-keep pl-5 text-sm text-muted-foreground">
          <li>메일이 안 보이면 스팸함도 확인해 주세요.</li>
          {/* Whether the address has an account is not told, only what to do in either case. */}
          {kind === "signup" && <li>이미 가입한 주소에는 메일이 가지 않아요.</li>}
          {kind === "forgot" && <li>가입한 주소에만 메일이 가요.</li>}
        </ul>
        {kind !== "keep" && <Link href={`/login${query}`} className="mt-4 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">로그인으로</Link>}
      </div>
    );
  }

  return (
    <form action={run} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {kind === "signup" && (
        <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} hint="친구들에게 보여요." defaultValue={state.values?.name} error={state.fields?.name} />
      )}
      {kind !== "update" && (
        <TextField label="이메일" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} error={state.fields?.email} />
      )}
      {kind !== "forgot" && kind !== "keep" && (
        <TextField label={kind === "update" ? "새 비밀번호" : "비밀번호"} name="password" type="password" autoComplete={isNew ? "new-password" : "current-password"} hint={isNew ? "8자 이상" : undefined} error={state.fields?.password} />
      )}
      {state.error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{state.error}</p>}
      <Button size="lg" className="w-full" disabled={pending}>{pending ? busy : submit}</Button>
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
