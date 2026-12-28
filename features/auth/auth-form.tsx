"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/text-field";
import { toast } from "@/components/ui/toast";
import { type AuthState, keepGuest, login, requestPasswordReset, resendConfirmation, setFirstPassword, signup, updatePassword } from "./actions";

const FORMS = {
  login: { action: login, submit: "로그인", busy: "로그인하는 중…" },
  signup: { action: signup, submit: "가입하고 시작하기", busy: "가입하는 중…" },
  resend: { action: resendConfirmation, submit: "인증 메일 받기", busy: "보내는 중…" },
  forgot: { action: requestPasswordReset, submit: "재설정 메일 받기", busy: "보내는 중…" },
  keep: { action: keepGuest, submit: "확인 메일 받기", busy: "보내는 중…" },
  first: { action: setFirstPassword, submit: "계정 만들기", busy: "만드는 중…" },
  update: { action: updatePassword, submit: "비밀번호 바꾸기", busy: "바꾸는 중…" },
};
export type AuthKind = keyof typeof FORMS;
/** Supabase sends one email a minute to the same address. */
const AGAIN_AFTER = 60;

function SentMail({ kind, email, next }: { kind: AuthKind; email: string; next?: string }) {
  const [left, setLeft] = useState(AGAIN_AFTER);
  const [state, run, pending] = useActionState<AuthState, FormData>(async (before, form) => {
    const result = await (kind === "signup" ? resendConfirmation : FORMS[kind].action)(before, form);
    if (result.sentTo) toast("메일을 다시 보냈어요.");
    setLeft(result.sentTo ? AGAIN_AFTER : 0);
    return result;
  }, {});
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  return (
    <div className="border-t-2 border-foreground pt-5 leading-relaxed">
      <div role="status">
        <p className="text-lg font-bold">메일함을 확인해 주세요.</p>
        <p className="mt-3 font-bold [overflow-wrap:anywhere]">{email}</p>
        <p className="break-keep">{kind === "forgot" ? "비밀번호 재설정" : "인증"} 메일을 보냈어요.</p>
      </div>
      <ul className="mt-4 list-disc space-y-1 break-keep pl-5 text-sm text-muted-foreground">
        <li>메일이 안 보이면 스팸함도 확인해 주세요.</li>
        {/* Whether the address has an account is not told, only what to do in either case. */}
        {(kind === "signup" || kind === "resend") && <li>이미 가입한 주소에는 메일이 가지 않아요.</li>}
        {kind === "forgot" && <li>가입한 주소에만 메일이 가요.</li>}
      </ul>
      <form action={run} className="mt-5">
        <input type="hidden" name="email" value={email} />
        {next && <input type="hidden" name="next" value={next} />}
        <Button variant="outline" size="lg" className="tabular-nums" disabled={pending || waiting}>{pending ? "보내는 중…" : waiting ? `메일 다시 받기 (${left}초)` : "메일 다시 받기"}</Button>
        {state.error && <p role="alert" className="mt-2 break-keep text-sm font-bold text-destructive">{state.error}</p>}
      </form>
      {kind !== "keep" && <Link href={`/login${query(next)}`} className="mt-3 inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">로그인으로</Link>}
    </div>
  );
}
const query = (next?: string) => (next ? `?next=${encodeURIComponent(next)}` : "");

export function AuthForm({ kind, next }: { kind: AuthKind; next?: string }) {
  const { action, submit, busy } = FORMS[kind];
  const [state, run, pending] = useActionState<AuthState, FormData>(action, {});
  const [again, resend, resending] = useActionState<AuthState, FormData>(resendConfirmation, {});
  const isNew = kind === "signup" || kind === "first" || kind === "update";

  const sentTo = state.sentTo ?? again.sentTo;
  if (sentTo) return <SentMail kind={again.sentTo ? "resend" : kind} email={sentTo} next={next} />;

  return (
    <form action={run} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {kind === "signup" && (
        <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} hint="앨범을 함께 쓰는 사람에게 보여요." defaultValue={state.values?.name} error={state.fields?.name} />
      )}
      {kind !== "update" && kind !== "first" && (
        <TextField label="이메일" name="email" type="email" autoComplete="email" defaultValue={state.values?.email} error={state.fields?.email} />
      )}
      {(kind === "login" || isNew) && (
        <PasswordField label={kind === "update" ? "새 비밀번호" : "비밀번호"} name="password" autoComplete={isNew ? "new-password" : "current-password"} hint={isNew ? "8자 이상" : undefined} error={state.fields?.password} />
      )}
      {state.error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{state.error}</p>}
      {state.unconfirmed && (
        <div>
          <Button variant="outline" size="lg" className="w-full" formAction={resend} disabled={pending || resending}>{resending ? "보내는 중…" : "인증 메일 다시 받기"}</Button>
          {again.error && <p role="alert" className="mt-2 break-keep text-sm font-bold text-destructive">{again.error}</p>}
        </div>
      )}
      <Button size="lg" className="w-full" disabled={pending || resending}>{pending ? busy : submit}</Button>
      {kind === "login" && (
        <div className="flex flex-wrap justify-between gap-x-4 text-sm">
          <Link href={`/signup${query(next)}`} className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">처음이에요, 가입할게요</Link>
          <Link href={`/auth/forgot-password${query(next)}`} className="inline-flex min-h-11 items-center underline underline-offset-4">비밀번호 찾기</Link>
        </div>
      )}
      {(kind === "signup" || kind === "forgot" || kind === "resend") && (
        <Link href={`/login${query(next)}`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">이미 계정이 있어요</Link>
      )}
    </form>
  );
}
