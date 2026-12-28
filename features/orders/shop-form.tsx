"use client";

import { type FormEvent, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { toast } from "@/components/ui/toast";
import type { Shop } from "@/lib/prices";
import { type ShopState, saveShop } from "./actions";

const text = (value: number | null) => value?.toLocaleString("ko-KR") ?? "";

export function ShopForm({ shop }: { shop: Shop }) {
  const [{ error, fields = {} }, setState] = useState<ShopState>({});
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      const result: ShopState = await saveShop(form).catch(() => ({ error: "연결이 끊겼어요. 다시 시도해 주세요." }));
      setState(result);
      if (result.saved) toast("저장했어요.");
    });
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <TextField label="책 한 권 (원)" name="book_won" inputMode="numeric" defaultValue={text(shop.book_won)} placeholder="19,900" error={fields.book_won} />
        <div>
          <label htmlFor="base_pages" className="text-sm font-bold">기본 쪽수</label>
          <select id="base_pages" name="base_pages" defaultValue={shop.base_pages} className="mt-2 h-12 w-full rounded-[10px] border bg-card px-3 text-base">
            {[...new Set([...Array.from({ length: 16 }, (_, i) => (i + 1) * 4), shop.base_pages])].map((pages) => <option key={pages} value={pages}>{pages}쪽까지</option>)}
          </select>
        </div>
        <TextField label="4쪽 늘 때마다 (원)" name="sheet_won" inputMode="numeric" defaultValue={text(shop.sheet_won)} error={fields.sheet_won} />
        <TextField label="배송비 (원)" name="shipping_won" inputMode="numeric" defaultValue={text(shop.shipping_won)} error={fields.shipping_won} />
        <TextField label="무료 배송 기준 (원, 선택)" name="free_from_won" inputMode="numeric" defaultValue={text(shop.free_from_won)} hint="책값 합계가 이 금액 이상이면 배송비를 받지 않아요." error={fields.free_from_won} />
        <TextField label="입금 계좌 (선택)" name="bank_account" maxLength={100} defaultValue={shop.bank_account} placeholder="은행, 계좌번호, 예금주" hint="카드 결제가 꺼져 있을 때 안내해요." error={fields.bank_account} />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-bold"><input type="checkbox" name="selling" defaultChecked={shop.selling} className="size-5 accent-primary" />이 가격으로 판매하기</label>
      {error && <p role="alert" className="break-keep font-bold text-destructive">{error}</p>}
      <Button size="lg" disabled={pending}>{pending ? "저장하는 중…" : "저장"}</Button>
    </form>
  );
}
