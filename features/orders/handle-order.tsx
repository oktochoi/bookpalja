"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { TextField } from "@/components/ui/text-field";
import { ORDER_STATUS } from "@/lib/orders";
import type { OrderStatus } from "@/lib/supabase/database.types";
import { type HandleState, handleOrder } from "./actions";

type Props = { id: string; status: OrderStatus; /** What it may become now. */ next: OrderStatus[]; /** False once the amount is settled. */ priced: boolean; price: number | null; tracking: string; message: string };

export function HandleOrder({ id, status, next, priced, price, tracking, message }: Props) {
  const [state, setState] = useState<HandleState>({});
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      const result: HandleState = await handleOrder(id, status, {}, form).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      setState(result);
      if (result.saved) toast("저장했어요.");
    });
  }
  return (
    <form onSubmit={submit} onChange={() => setState({})} className="space-y-5">
      <div>
        <label htmlFor="status" className="text-sm font-bold">진행 상태</label>
        <select id="status" name="status" defaultValue={status} className="mt-2 h-12 w-full rounded-[10px] border bg-card px-3 text-base">
          {next.map((value) => <option key={value} value={value}>{ORDER_STATUS[value].label}</option>)}
        </select>
      </div>
      {priced && <TextField label="금액 (원)" name="price_won" inputMode="numeric" defaultValue={price?.toLocaleString("ko-KR") ?? ""} placeholder="19,900" />}
      <TextField label="택배사와 송장번호" name="tracking" maxLength={60} defaultValue={tracking} />
      <div>
        <label htmlFor="message" className="text-sm font-bold">주문한 사람에게 보일 안내</label>
        <textarea id="message" name="message" rows={4} maxLength={500} defaultValue={message} placeholder="입금 계좌, 예상 도착일 등" className="mt-2 w-full rounded-[10px] border bg-card p-3 text-base" />
      </div>
      {state.error && <p role="alert" className="break-keep font-bold text-destructive">{state.error}</p>}
      <Button size="lg" className="w-full" disabled={pending}>{pending ? "저장하는 중…" : "저장"}</Button>
    </form>
  );
}
