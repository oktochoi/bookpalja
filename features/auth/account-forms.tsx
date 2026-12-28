"use client";

import Link from "next/link";
import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/text-field";
import { toast } from "@/components/ui/toast";
import { type AccountState, deleteAccount, rename } from "./account-actions";

const LOST = { error: "연결이 끊겼어요. 다시 시도해 주세요." };

export function RenameForm({ name }: { name: string }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("name"));
    start(async () => {
      const result: AccountState = await rename(value).catch(() => LOST);
      setError(result.error);
      if (result.saved) toast("이름을 바꿨어요.");
    });
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="이름" name="name" autoComplete="nickname" maxLength={20} defaultValue={name} hint="앨범을 함께 쓰는 사람에게 보여요." error={error} />
      <Button variant="outline" size="lg" disabled={pending}>{pending ? "바꾸는 중…" : "이름 바꾸기"}</Button>
    </form>
  );
}

export function DeleteAccount({ guest }: { guest: boolean }) {
  const [{ error, password, orders }, setState] = useState<AccountState>({});
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("sure") !== "on") return setState({ error: "내용을 확인하고 체크해 주세요." });
    const typed = guest ? null : String(form.get("password") ?? "");
    start(async () => setState((await deleteAccount(typed).catch(() => LOST)) ?? {}));
  }
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center underline underline-offset-4">{guest ? "내 기록 모두 지우기" : "회원 탈퇴"}</summary>
      <ul className="mt-3 list-disc space-y-1.5 break-keep pl-5 text-sm leading-relaxed text-muted-foreground">
        <li>내가 올린 사진과 글을 모두 지워요. 다른 멤버가 만든 책에서도 빠져요.</li>
        <li>나만 쓰던 앨범과 그 안의 책은 지워져요. 선물한 책도 받은 사람이 볼 수 없어요.</li>
        <li>함께 쓰는 앨범과 그 안의 책은 남아요. 내가 방장이면 먼저 들어온 멤버가 방장이 돼요.</li>
        <li>주문 기록과 주문할 때 만든 인쇄용 파일은 남아요. 이미 인쇄한 책에서는 사진을 뺄 수 없어요.</li>
        <li>되돌릴 수 없어요.</li>
      </ul>
      <form onSubmit={submit} noValidate className="mt-5 space-y-4">
        {!guest && <PasswordField label="비밀번호" name="password" autoComplete="current-password" error={password} />}
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold"><input type="checkbox" name="sure" className="size-5 accent-primary" />위 내용을 확인했어요.</label>
        {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
        {orders && <Link href="/orders" className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4">내 주문 보기</Link>}
        <Button variant="destructive" size="lg" disabled={pending}>{pending ? "지우는 중…" : guest ? "모두 지우고 나가기" : "탈퇴하기"}</Button>
      </form>
    </details>
  );
}
