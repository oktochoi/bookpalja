"use client";

import { TextArea } from "@/components/ui/text-field";
import { textLink } from "@/components/ui/text-link";
import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { askToCancel } from "./actions";

export function AskToCancel({ orderId, transfer }: { orderId: string; transfer: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
    start(async () => setError((await askToCancel(orderId, reason).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }))).error));
  }
  return (
    <details>
      <summary className={textLink()}>취소 요청하기</summary>
      <form onSubmit={submit} className="mt-2">
        <TextArea label={transfer ? "취소하는 이유와 환불받을 계좌" : "취소하는 이유"} name="reason" maxLength={300} placeholder={transfer ? "이유, 은행, 계좌번호, 예금주" : undefined} />
        {error && <p role="alert" className="break-keep text-sm font-bold text-destructive">{error}</p>}
        <Button variant="outline" className="mt-2" disabled={pending}>{pending ? "보내는 중…" : "요청 보내기"}</Button>
      </form>
    </details>
  );
}
